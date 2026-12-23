import { ErrorCode } from "@loomkeep/shared/catalog";
import { CreatorSource } from "@loomkeep/shared/contracts";
import { Domain, MusicSource } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { MusicItem } from "@prisma/client";
import { AppException } from "../common/app.exception";
import {
  assertSomeRefreshed,
  isCatalogFresh,
  notFailedSince,
  type RefreshOutcome,
  summarizeRefresh,
} from "../common/catalog-sync.util";
import { startOfUtcDay } from "../common/date.util";
import { ExpiringCache } from "../common/expiring-cache.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { isDomainOffered } from "../instance-settings/instance-domains";
import { JOB_KEYS } from "../jobs/job-keys";
import {
  JOB_SKIPPED,
  JobRunService,
  type JobSkipped,
} from "../jobs/job-run.service";
import { PrismaService } from "../prisma/prisma.service";
import { isItemUpcoming } from "../work/release-date.util";
import type { MusicBarcodeResponseDto } from "./dto/music-barcode-response.dto";
import type {
  MusicDetails,
  MusicExtrasResponseDto,
} from "./dto/music-detail-response.dto";
import type { MusicSummaryResponseDto } from "./dto/music-summary-response.dto";
import type { TrackCreditsResponseDto } from "./dto/music-track-credits-response.dto";
import { toReleasePrecision } from "./music-release.util";
import { LocalMusicBrainzCatalog } from "./providers/local-musicbrainz.catalog";
import type {
  MusicCatalogProvider,
  ProviderMusicDetails,
} from "./providers/music-provider.types";
import { MusicBrainzProvider } from "./providers/musicbrainz.provider";
import {
  WikipediaProvider,
  type WikipediaSummary,
} from "./providers/wikipedia.provider";

// A cached album referenced by users is refreshed at most once a day.

// As lazy as the books' refresh: an album's metadata barely moves, and
// MusicBrainz takes one request a second from the whole instance, shared with
// every search and import. One album at a time, 100 a run: under two minutes
// of the provider's time every 6 hours.
const BACKGROUND_SYNC_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const UPCOMING_SYNC_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_REFRESHED_PER_RUN = 100;

// MusicBrainz answers one request a second for the whole instance: a search,
// an album page or its extras seen in the last day are answered from memory.
const LIVE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const LIVE_CACHE_MAX_ENTRIES = 500;

@Injectable()
export class MusicItemService {
  private readonly logger = new Logger(MusicItemService.name);
  private readonly searches = new ExpiringCache<MusicSummaryResponseDto[]>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  private readonly details = new ExpiringCache<ProviderMusicDetails>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  private readonly extras = new ExpiringCache<MusicExtrasResponseDto>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  private readonly trackCredits = new ExpiringCache<TrackCreditsResponseDto[]>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  // By album and language; an album without an article is kept as null.
  private readonly summaries = new ExpiringCache<WikipediaSummary | null>(
    LIVE_CACHE_TTL_MS,
    LIVE_CACHE_MAX_ENTRIES,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly musicBrainzProvider: MusicBrainzProvider,
    private readonly localCatalog: LocalMusicBrainzCatalog,
    private readonly wikipedia: WikipediaProvider,
    private readonly jobRuns: JobRunService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Every 6h, like the other domains' refreshes: re-sync tracked albums whose
   * cache is older than a week.
   */
  @Cron(CronExpression.EVERY_6_HOURS, { name: JOB_KEYS.MUSIC_REFRESH_STALE })
  async refreshStale(): Promise<number | JobSkipped> {
    if (!isDomainOffered(this.config, Domain.MUSIC)) return 0;
    const run = await this.jobRuns.record(
      JOB_KEYS.MUSIC_REFRESH_STALE,
      async () => assertSomeRefreshed(await this.runRefreshStale(), "album"),
      summarizeRefresh("music item"),
    );
    return run === JOB_SKIPPED ? run : run.refreshed;
  }

  private async runRefreshStale(): Promise<RefreshOutcome> {
    const staleBefore = new Date(Date.now() - BACKGROUND_SYNC_TTL_MS);
    const upcomingStaleBefore = new Date(Date.now() - UPCOMING_SYNC_TTL_MS);
    const items = await this.prisma.musicItem.findMany({
      where: {
        AND: [
          {
            OR: [
              { lastSyncedAt: { lt: staleBefore } },
              // An announced album's date moves: its reminder must follow it.
              {
                lastSyncedAt: { lt: upcomingStaleBefore },
                releaseDate: { gte: startOfUtcDay(new Date()) },
              },
            ],
          },
          notFailedSince(staleBefore),
        ],
        entries: { some: {} },
      },
      orderBy: { lastSyncedAt: "asc" },
      take: MAX_REFRESHED_PER_RUN,
      select: { id: true },
    });

    const failedIds: string[] = [];

    for (const item of items) {
      try {
        const refreshed = await this.forceRefresh(item.id);
        // A partial fetch (MusicBrainz cut it short) leaves the copy stale:
        // set aside like a failure, or it would head every run's queue.
        if (refreshed.lastSyncedAt < staleBefore) failedIds.push(item.id);
      } catch (err) {
        this.logger.error(`Refresh failed for album ${item.id}`, err);
        failedIds.push(item.id);
      }
    }

    await this.prisma.musicItem.updateMany({
      where: { id: { in: failedIds } },
      data: { syncFailedAt: new Date() },
    });
    return {
      refreshed: items.length - failedIds.length,
      failed: failedIds.length,
    };
  }

  /** MusicBrainz is the only source today. */
  providerFor(): MusicCatalogProvider {
    return this.musicBrainzProvider;
  }

  async search(query: string): Promise<MusicSummaryResponseDto[]> {
    const key = query.trim().toLowerCase().replace(/\s+/g, " ");
    const cached = this.searches.get(key);
    if (cached) return cached;

    try {
      const results =
        (await this.searchLocally(query)) ??
        (await this.musicBrainzProvider.search(query));
      this.searches.set(key, results);
      return results;
    } catch (err) {
      this.logger.warn("MusicBrainz search failed", err);
      return [];
    }
  }

  /**
   * The album a scanned disc belongs to (MUS-70). EAN-8 to EAN-14, UPC
   * included; anything else can't be a disc's code.
   */
  async findByBarcode(barcode: string): Promise<MusicBarcodeResponseDto> {
    const match = /^\d{8,14}$/.test(barcode)
      ? await this.musicBrainzProvider.findByBarcode(barcode)
      : null;

    if (!match) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogBarcodeNotFound,
        undefined,
        `No album for barcode ${barcode}`,
      );
    }

    return {
      source: MusicSource.MUSICBRAINZ,
      sourceId: match.releaseGroupId,
      format: match.format,
    };
  }

  /**
   * The title and primary type of each album known to the local catalog,
   * else to the albums already stored. Never the live API: an import asks for
   * hundreds at once. An album neither knows is left out.
   */
  async albumTypes(
    sourceIds: string[],
  ): Promise<Map<string, { title: string; type: string | null }>> {
    const known = (await this.localCatalog.isReady())
      ? await this.localCatalog.albumTypes(sourceIds).catch((err) => {
          this.logger.warn("Local MusicBrainz album types unreadable", err);
          return new Map<string, { title: string; type: string | null }>();
        })
      : new Map<string, { title: string; type: string | null }>();

    const missing = sourceIds.filter((id) => !known.has(id));
    if (missing.length === 0) return known;

    const stored = await this.prisma.musicExternalId.findMany({
      where: { source: MusicSource.MUSICBRAINZ, externalId: { in: missing } },
      select: {
        externalId: true,
        musicItem: { select: { title: true, albumType: true } },
      },
    });

    for (const ref of stored) {
      known.set(ref.externalId, {
        title: ref.musicItem.title,
        type: ref.musicItem.albumType,
      });
    }

    return known;
  }

  /** Null when the local catalog can't answer: the live API does. */
  private async searchLocally(
    query: string,
  ): Promise<MusicSummaryResponseDto[] | null> {
    if (!(await this.localCatalog.isReady())) return null;

    try {
      return await this.localCatalog.search(query);
    } catch (err) {
      this.logger.warn("Local MusicBrainz search failed", err);
      return null;
    }
  }

  /** Live details, or from memory: nothing is persisted. */
  private async liveDetails(sourceId: string): Promise<ProviderMusicDetails> {
    const cached = this.details.get(sourceId);
    if (cached) return cached;

    const details = await this.fetchDetails(sourceId);
    // Without its editions the page lacks its tracks: the next visit retries.
    if (!details.partial) this.details.set(sourceId, details);
    return details;
  }

  /**
   * The album from the local catalog and its editions from the API (one
   * call), or all of it from the API when the catalog can't answer.
   */
  private async fetchDetails(sourceId: string): Promise<ProviderMusicDetails> {
    const details = await this.fetchAlbum(sourceId);
    return { ...details, genres: await this.genresOf(details.wikidataId) };
  }

  /**
   * From Wikidata (CC0): MusicBrainz's genres are non-commercial (MUS-15).
   * Null when Wikidata doesn't answer, so the stored genres stay.
   */
  private async genresOf(wikidataId: string | null): Promise<string[] | null> {
    if (!wikidataId) return [];

    try {
      return await this.wikipedia.genres(wikidataId);
    } catch (err) {
      this.logger.warn(`Wikidata genres of ${wikidataId} unavailable`, err);
      return null;
    }
  }

  private async fetchAlbum(sourceId: string): Promise<ProviderMusicDetails> {
    if (await this.localCatalog.isReady()) {
      const core = await this.localCatalog.getCore(sourceId).catch((err) => {
        this.logger.warn(`Local MusicBrainz album ${sourceId} unreadable`, err);
        return null;
      });
      if (core) return this.musicBrainzProvider.withEditions(core);
    }

    return this.providerFor().getDetails(sourceId);
  }

  async getLiveDetails(
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicDetails> {
    const details = await this.liveDetails(sourceId);
    return {
      ...details.summary,
      artistRefs: details.artistCredits.map(artistRef),
      genres: details.genres ?? [],
      albumType: details.albumType,
      trackCount: details.trackCount,
      releaseDate: details.releaseDate,
      releaseDatePrecision: details.releaseDatePrecision,
      upcoming: isItemUpcoming({
        releaseDate: details.releaseDate ? new Date(details.releaseDate) : null,
        releaseDatePrecision: toReleasePrecision(details.releaseDatePrecision),
      }),
      disambiguation: details.disambiguation,
      externalLinks: details.externalLinks,
      listenLinks: details.listenLinks,
      label: details.label,
      catalogNumber: details.catalogNumber,
      tracks: details.tracks,
      totalDurationMs: details.totalDurationMs,
    };
  }

  /** The album's Wikipedia introduction in `lang`, else in English. */
  async getWikipediaSummary(
    source: MusicSource,
    sourceId: string,
    lang: string,
  ): Promise<WikipediaSummary | null> {
    const key = `${sourceId}:${lang}`;
    const cached = this.summaries.get(key);
    if (cached !== undefined) return cached;

    const { wikidataId } = await this.liveDetails(sourceId);
    if (!wikidataId) return null;

    try {
      const summary = await this.wikipedia.summary(wikidataId, lang);
      this.summaries.set(key, summary);
      return summary;
    } catch (err) {
      this.logger.warn(`Wikipedia summary of ${sourceId} unavailable`, err);
      return null;
    }
  }

  /**
   * Who plays, sings and produced each track, once the page is on screen:
   * empty, and asked again next time, when MusicBrainz fails.
   */
  async getTrackCredits(
    source: MusicSource,
    sourceId: string,
  ): Promise<TrackCreditsResponseDto[]> {
    const cached = this.trackCredits.get(sourceId);
    if (cached) return cached;

    const { releaseId } = await this.liveDetails(sourceId);
    if (!releaseId) return [];

    try {
      const credits = await this.musicBrainzProvider.trackCredits(releaseId);
      this.trackCredits.set(sourceId, credits);
      return credits;
    } catch (err) {
      this.logger.warn(`Track credits of ${sourceId} unavailable`, err);
      return [];
    }
  }

  /** What an album page shows below the fold, once the page is on screen. */
  async getExtras(
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicExtrasResponseDto> {
    const cached = this.extras.get(sourceId);
    if (cached) return cached;

    const extraCoverImages =
      await this.musicBrainzProvider.extraCoverImages(sourceId);
    const extras = { extraCoverImages: extraCoverImages ?? [] };
    // A failed archive is asked again next time, not remembered as empty.
    if (extraCoverImages !== null) this.extras.set(sourceId, extras);
    return extras;
  }

  /**
   * On-demand cache entry point: called when a user starts referencing an
   * album. Fetches from the canonical source and persists it with its
   * external IDs. Throttled by lastSyncedAt (24h TTL).
   */
  async upsertFromSource(
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicItem> {
    const existingRef = await this.prisma.musicExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: { musicItem: true },
    });

    if (existingRef && isCatalogFresh(existingRef.musicItem.lastSyncedAt)) {
      return existingRef.musicItem;
    }

    let details: ProviderMusicDetails;

    try {
      details = await this.liveDetails(sourceId);
    } catch (err) {
      // A provider outage or rate limit mustn't block tracking a work the
      // cache already holds: the stale copy serves until the next refresh.
      if (!existingRef) throw err;
      this.logger.warn(
        `MusicBrainz ${sourceId} unavailable, serving the cached copy`,
        err,
      );
      return existingRef.musicItem;
    }

    return this.persistDetails(source, details);
  }

  /**
   * Persist an album from details already fetched from the provider (create
   * or refresh).
   */
  async persistDetails(
    source: MusicSource,
    details: ProviderMusicDetails,
  ): Promise<MusicItem> {
    const canonicalId = details.externalIds.find(
      (ext) => ext.source === source,
    )?.externalId;

    if (!canonicalId) {
      throw new Error(`Provider details for ${source} carry no ${source} id`);
    }

    const existingRef = await this.prisma.musicExternalId.findUnique({
      where: { source_externalId: { source, externalId: canonicalId } },
    });
    if (existingRef) return this.refresh(existingRef.musicItemId, details);

    try {
      return await this.createFresh(source, details);
    } catch (err) {
      // Two requests can reach here for the same uncached work (two users
      // tracking it at once, a double click, an import resolving in
      // parallel): the loser violates the external id's unique constraint.
      // The winner's row is what it was about to create — adopt it, as
      // MediaItemService does, rather than fail the request with a 500.
      if (!isUniqueViolation(err)) throw err;

      const winner = await this.prisma.musicExternalId.findUnique({
        where: { source_externalId: { source, externalId: canonicalId } },
        include: { musicItem: true },
      });
      if (winner) return winner.musicItem;
      throw err;
    }
  }

  /** Admin-triggered re-sync: refetches from the canonical source, bypassing the TTL. */
  async forceRefresh(musicItemId: string): Promise<MusicItem> {
    const item = await this.prisma.musicItem.findUniqueOrThrow({
      where: { id: musicItemId },
      include: { externalIds: true },
    });
    const sourceId = item.externalIds.find(
      (ext) => ext.source === item.canonicalSource,
    )?.externalId;

    if (!sourceId) {
      throw new Error(`Album ${musicItemId} has no ${item.canonicalSource} id`);
    }

    const details = await this.fetchDetails(sourceId);
    return this.persistDetails(item.canonicalSource as MusicSource, details);
  }

  private async createFresh(
    source: MusicSource,
    details: ProviderMusicDetails,
  ): Promise<MusicItem> {
    return this.prisma.musicItem.create({
      data: {
        ...this.baseFields(details),
        // Stale from the start: the next visit fetches the missing tracks.
        ...(details.partial ? { lastSyncedAt: new Date(0) } : {}),
        canonicalSource: source,
        credits: { create: creditRows(details) },
        externalIds: {
          create: details.externalIds.map((ext) => ({
            source: ext.source,
            externalId: ext.externalId,
          })),
        },
      },
    });
  }

  private async refresh(
    musicItemId: string,
    details: ProviderMusicDetails,
  ): Promise<MusicItem> {
    const item = await this.prisma.musicItem.update({
      where: { id: musicItemId },
      data: {
        ...this.baseFields(details),
        credits: { deleteMany: {}, create: creditRows(details) },
      },
    });

    for (const ext of details.externalIds) {
      await this.prisma.musicExternalId.upsert({
        where: {
          source_externalId: { source: ext.source, externalId: ext.externalId },
        },
        update: { musicItemId },
        create: { musicItemId, source: ext.source, externalId: ext.externalId },
      });
    }

    return item;
  }

  private baseFields(details: ProviderMusicDetails) {
    return {
      title: details.summary.title,
      artists: details.summary.artists,
      coverUrl: details.summary.coverUrl,
      releaseDate: details.releaseDate ? new Date(details.releaseDate) : null,
      releaseDatePrecision: details.releaseDate
        ? toReleasePrecision(details.releaseDatePrecision)
        : null,
      // Wikidata didn't answer: the stored genres stay.
      ...(details.genres ? { genres: details.genres } : {}),
      albumType: details.albumType,
      // A partial fetch knows nothing of the tracks: what is stored stays,
      // and the copy stays stale so the next visit tries again.
      ...(details.partial
        ? {}
        : {
            trackCount: details.trackCount,
            runtimeMin: details.totalDurationMs
              ? Math.round(details.totalDurationMs / 60_000)
              : null,
            lastSyncedAt: new Date(),
            syncFailedAt: null,
          }),
    };
  }
}

function creditRows(details: ProviderMusicDetails) {
  return details.artistCredits.map((artist, position) => ({
    position,
    artistId: artist.id,
    name: artist.name,
    sortName: artist.sortName,
  }));
}

function artistRef(artist: { id: string; name: string }) {
  return {
    source: CreatorSource.MUSICBRAINZ,
    id: artist.id,
    name: artist.name,
  };
}
