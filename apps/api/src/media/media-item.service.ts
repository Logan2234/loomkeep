import type { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { Domain } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import { Prisma, type MediaItem } from "@prisma/client";
import {
  assertSomeRefreshed,
  CATALOG_SYNC_TTL_MS,
  isCatalogFresh,
  notFailedSince,
  summarizeRefresh,
  type RefreshOutcome,
} from "../common/catalog-sync.util";
import { mapWithConcurrency } from "../common/concurrency.util";
import { DAY_MS } from "../common/date.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { isDomainOffered } from "../instance-settings/instance-domains";
import { JOB_KEYS } from "../jobs/job-keys";
import {
  JOB_SKIPPED,
  JobRunService,
  type JobSkipped,
} from "../jobs/job-run.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  episodeFields,
  syncEpisodes,
  UNREFERENCED_EPISODE,
} from "./episode-sync.writer";
import type { MediaDetails } from "./media-details.types";
import { MediaTranslationService } from "./media-translation.service";
import type {
  CatalogProvider,
  ProviderMediaDetails,
  ProviderSeason,
  ProviderStreamingOffer,
} from "./providers/provider.types";
import { TmdbProvider } from "./providers/tmdb.provider";
import { SagaSyncService } from "./saga-sync.service";

// A cached media referenced by users is refreshed at most once a day.

// Upper bound on how many stale media items one cron execution refreshes.
// The cron runs every 6h; at this cap and the concurrency below, a full
// batch (even at the ~1req/s TMDB throttle floor) finishes well
// within that window with headroom to spare, instead of an unbounded run
// growing without limit as the tracked catalog grows.
const MAX_REFRESHED_PER_RUN = 500;

// Low concurrency on purpose: it just lets a few independent media items
// overlap their network latency instead of refreshing one at a time.
const REFRESH_CONCURRENCY = 3;

// An ended or canceled series or anime gets no new episodes and, unlike
// films, has no saga whose sequel must be spotted the same day: a week is
// enough to catch a revival or a late fix. TMDB's own status strings.
const ENDED_SERIES_SYNC_TTL_MS = 7 * DAY_MS;
const ENDED_SERIES_STATUSES = ["Ended", "Canceled"];

/**
 * The types a work of `type` may be stored under: a TMDB show is a SERIES or
 * an ANIME (never both), so a lookup by either finds it.
 */
export function storedTypesFor(type: MediaType): MediaType[] {
  return type === "MOVIE" ? ["MOVIE"] : ["SERIES", "ANIME"];
}

const UNREFERENCED_SEASON = {
  workTarget: { is: null },
  episodes: { none: { NOT: UNREFERENCED_EPISODE } },
} satisfies Prisma.SeasonWhereInput;

@Injectable()
export class MediaItemService {
  private readonly logger = new Logger(MediaItemService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tmdbProvider: TmdbProvider,
    private readonly jobRuns: JobRunService,
    private readonly sagas: SagaSyncService,
    private readonly config: ConfigService,
    private readonly translations: MediaTranslationService,
  ) {}

  /**
   * Every 6h: re-sync tracked (non-dropped) media whose cache is stale, so
   * newly announced episodes reach the DB before the notification scan looks
   * for them. One upsert per distinct MediaItem, regardless of follower count.
   * Films get their saga re-read on the same pass, which is how a newly
   * announced sequel is spotted.
   */
  @Cron(CronExpression.EVERY_6_HOURS, { name: JOB_KEYS.MEDIA_REFRESH_STALE })
  async refreshStale(): Promise<number | JobSkipped> {
    // A domain the instance no longer offers may have lost its catalogue key.
    if (!isDomainOffered(this.config, Domain.MEDIA)) return 0;
    const run = await this.jobRuns.record(
      JOB_KEYS.MEDIA_REFRESH_STALE,
      async () => assertSomeRefreshed(await this.runRefreshStale(), "media"),
      summarizeRefresh("media item"),
    );
    return run === JOB_SKIPPED ? run : run.refreshed;
  }

  private async runRefreshStale(): Promise<RefreshOutcome> {
    const now = Date.now();
    const items = await this.prisma.mediaItem.findMany({
      where: {
        entries: { some: { status: { not: "DROPPED" } } },
        AND: [notFailedSince(new Date(now - CATALOG_SYNC_TTL_MS))],
        // Spelled as positives: a NOT over `status` would drop the rows
        // where it is null.
        OR: [
          { lastSyncedAt: { lt: new Date(now - ENDED_SERIES_SYNC_TTL_MS) } },
          {
            lastSyncedAt: { lt: new Date(now - CATALOG_SYNC_TTL_MS) },
            OR: [
              { type: "MOVIE" },
              { status: null },
              { status: { notIn: ENDED_SERIES_STATUSES } },
            ],
          },
        ],
      },
      // Most stale first, so a catalog bigger than MAX_REFRESHED_PER_RUN
      // never starves the items that have been waiting the longest.
      orderBy: { lastSyncedAt: "asc" },
      take: MAX_REFRESHED_PER_RUN,
      include: { externalIds: true },
    });

    const outcomes = await mapWithConcurrency(
      items,
      REFRESH_CONCURRENCY,
      async (item): Promise<boolean> => {
        const sourceId = item.externalIds.find(
          (ext) => ext.source === item.canonicalSource,
        )?.externalId;

        if (!sourceId) {
          this.logger.error(
            `Media ${item.id} has no ${item.canonicalSource} id to refresh from`,
          );
          return false;
        }

        try {
          await this.upsertFromSource(
            item.canonicalSource as CatalogSource,
            sourceId,
            item.type as MediaType,
          );
        } catch (err) {
          this.logger.error(`Refresh failed for media ${item.id}`, err);
          return false;
        }

        if (item.type === "MOVIE") {
          try {
            await this.sagas.sync(item.type as MediaType, sourceId);
          } catch (err) {
            this.logger.warn(`Saga sync failed for media ${item.id}`, err);
          }
        }

        return true;
      },
    );

    const failedIds = items.flatMap((item, i) => (outcomes[i] ? [] : item.id));
    await this.prisma.mediaItem.updateMany({
      where: { id: { in: failedIds } },
      data: { syncFailedAt: new Date() },
    });
    const refreshed = items.length - failedIds.length;

    if (refreshed > 0) {
      this.logger.log(
        `Refreshed ${refreshed}/${items.length} stale media item(s)`,
      );
    }

    return { refreshed, failed: failedIds.length };
  }

  /** Admin-triggered re-sync: refetches from the canonical source, bypassing the TTL. */
  async forceRefresh(mediaItemId: string): Promise<MediaItem> {
    const item = await this.prisma.mediaItem.findUniqueOrThrow({
      where: { id: mediaItemId },
      include: { externalIds: true },
    });
    const sourceId = item.externalIds.find(
      (ext) => ext.source === item.canonicalSource,
    )?.externalId;

    if (!sourceId) {
      throw new Error(`Media ${mediaItemId} has no ${item.canonicalSource} id`);
    }

    const source = item.canonicalSource as CatalogSource;
    // No `lang` here either — see the note in upsertFromSource().
    const details = await this.providerFor(source).getDetails(
      sourceId,
      item.type as MediaType,
    );
    return this.refresh(
      source,
      sourceId,
      mediaItemId,
      item.type as MediaType,
      details,
    );
  }

  // TMDB is the only media catalogue; callers still name the source they read.
  providerFor(_source: CatalogSource): CatalogProvider {
    return this.tmdbProvider;
  }

  /**
   * Live details straight from the provider — nothing is persisted.
   * `lang`: the signed-in user's locale, when known.
   */
  async getLiveDetails(
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
    lang?: string,
  ): Promise<MediaDetails> {
    const details = await this.providerFor(source).getDetails(
      sourceId,
      type,
      lang,
    );
    return {
      ...details.summary,
      overview: details.overview,
      backdropUrl: details.backdropUrl,
      genres: details.genres,
      status: details.status,
      releaseDate: details.releaseDate,
      movieReleaseDates: details.movieReleaseDates ?? [],
      runtimeMin: details.runtimeMin,
      seasons: details.seasons.map((season) => ({
        id: null,
        number: season.number,
        title: season.title,
        overview: season.overview,
        coverUrl: season.coverUrl,
        airDate: season.airDate,
        voteAverage: season.voteAverage,
        episodes: season.episodes.map((episode) => ({
          id: null,
          number: episode.number,
          title: episode.title,
          airDate: episode.airDate,
          runtimeMin: episode.runtimeMin,
          overview: episode.overview,
          stillUrl: episode.stillUrl,
          voteAverage: episode.voteAverage,
          voteCount: episode.voteCount,
        })),
      })),
    };
  }

  /**
   * On-demand cache entry point: called when a user starts referencing a media
   * (track, wishlist…). Fetches from the canonical source and persists the
   * media with its external IDs, seasons and episodes.
   */
  async upsertFromSource(
    source: CatalogSource,
    sourceId: string,
    type: MediaType,
  ): Promise<MediaItem> {
    const existingRef = await this.prisma.mediaExternalId.findFirst({
      where: {
        source,
        externalId: sourceId,
        type: { in: storedTypesFor(type) },
      },
      include: { mediaItem: true },
    });

    if (
      existingRef &&
      (type !== "MOVIE" || existingRef.mediaItem.movieReleaseDates !== null) &&
      isCatalogFresh(existingRef.mediaItem.lastSyncedAt)
    ) {
      return existingRef.mediaItem;
    }

    // Deliberately no `lang` here: the base MediaItem row must always be
    // DEFAULT_LOCALE ("en"), never a translation — translationFor()/
    // getMediaDetail() only skip the MediaItemTranslation lookup for that
    // locale because this call site guarantees it's what's actually stored.
    // Passing `lang` through here would silently break that guarantee.
    let details: ProviderMediaDetails;

    try {
      details = await this.providerFor(source).getDetails(sourceId, type);
    } catch (err) {
      // A provider outage or rate limit mustn't block tracking a work the
      // cache already holds: the stale copy serves until the next refresh.
      if (!existingRef) throw err;
      this.logger.warn(
        `${source} ${sourceId} unavailable, serving the cached copy`,
        err,
      );
      return existingRef.mediaItem;
    }

    // The caller's type is a hint: a TMDB show is a series or an anime as
    // TMDB classifies it now, and is stored under that type only.
    const storedType = type === "MOVIE" ? type : details.summary.type;

    if (existingRef) {
      if (existingRef.mediaItem.type !== storedType) {
        await this.retype(existingRef.mediaItemId, storedType);
      }

      return this.refresh(
        source,
        sourceId,
        existingRef.mediaItemId,
        storedType,
        details,
      );
    }

    try {
      return await this.createFresh(source, storedType, details);
    } catch (err) {
      // Two requests can reach here for the same uncached media — a double
      // click, two tabs, or an import resolving titles in parallel — since the
      // lookup above and this insert are seconds apart across a provider call.
      // The loser of that race violates MediaExternalId's unique constraint;
      // the winner's row is exactly what it was about to create, so adopt it
      // instead of failing the user's request with a 500.
      if (!isUniqueViolation(err)) throw err;

      const winner = await this.prisma.mediaExternalId.findUnique({
        where: {
          source_externalId_type: {
            source,
            externalId: sourceId,
            type: storedType,
          },
        },
        include: { mediaItem: true },
      });
      if (winner) return winner.mediaItem;
      throw err;
    }
  }

  /** A show TMDB now files the other side of the series/anime line. */
  private async retype(mediaItemId: string, type: MediaType): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.mediaItem.update({
        where: { id: mediaItemId },
        data: { type },
      }),
      this.prisma.mediaExternalId.updateMany({
        where: { mediaItemId },
        data: { type },
      }),
    ]);
  }

  private async createFresh(
    source: CatalogSource,
    type: MediaType,
    details: ProviderMediaDetails,
  ): Promise<MediaItem> {
    return this.prisma.mediaItem.create({
      data: {
        ...this.baseFields(details),
        type: type,
        canonicalSource: source,
        streamingOffers: details.streamingOffers?.length
          ? { createMany: { data: details.streamingOffers } }
          : undefined,
        externalIds: {
          create: details.externalIds.map((ext) => ({
            source: ext.source,
            externalId: ext.externalId,
            type,
          })),
        },
        seasons: {
          create: details.seasons.map((season) => ({
            number: season.number,
            ...seasonFields(season),
            episodes: {
              create: season.episodes.map((episode) => ({
                number: episode.number,
                ...episodeFields(episode),
              })),
            },
          })),
        },
      },
    });
  }

  private async refresh(
    source: CatalogSource,
    sourceId: string,
    mediaItemId: string,
    type: MediaType,
    details: ProviderMediaDetails,
  ): Promise<MediaItem> {
    // Marked fresh only once seasons and episodes are in (below): stamped
    // first, a failure midway left episodes missing for a whole TTL.
    const { lastSyncedAt, syncFailedAt, ...fields } = this.baseFields(details);
    await this.prisma.mediaItem.update({
      where: { id: mediaItemId },
      data: fields,
    });
    await this.replaceStreamingOffers(mediaItemId, details.streamingOffers);

    for (const ext of details.externalIds) {
      await this.prisma.mediaExternalId.upsert({
        where: {
          source_externalId_type: {
            source: ext.source,
            externalId: ext.externalId,
            type,
          },
        },
        update: { mediaItemId },
        create: {
          mediaItemId,
          source: ext.source,
          externalId: ext.externalId,
          type,
        },
      });
    }

    for (const season of details.seasons) {
      const storedSeason = await this.prisma.season.upsert({
        where: { mediaItemId_number: { mediaItemId, number: season.number } },
        update: seasonFields(season),
        create: {
          mediaItemId,
          number: season.number,
          ...seasonFields(season),
        },
      });

      await syncEpisodes(this.prisma, storedSeason.id, season.episodes);
    }

    if (details.allSeasonsRead) {
      await this.prisma.season.deleteMany({
        where: {
          mediaItemId,
          number: { notIn: details.seasons.map((season) => season.number) },
          ...UNREFERENCED_SEASON,
        },
      });
    }

    const item = await this.prisma.mediaItem.update({
      where: { id: mediaItemId },
      data: { lastSyncedAt, syncFailedAt },
    });

    await this.translations.refreshTranslations(mediaItemId, sourceId, type);
    return item;
  }

  private baseFields(details: ProviderMediaDetails) {
    return {
      title: details.summary.title,
      coverUrl: details.summary.coverUrl,
      backdropUrl: details.backdropUrl,
      overview: details.overview,
      releaseDate: details.releaseDate ? new Date(details.releaseDate) : null,
      movieReleaseDates: (details.movieReleaseDates ?? []).map((r) => ({
        ...r,
      })),
      status: details.status,
      genres: details.genres,
      originCountries: details.originCountries,
      runtimeMin: details.runtimeMin,
      isAdult: details.summary.isAdult,
      ...(details.streamingOffers ? { offersSyncedAt: new Date() } : {}),
      lastSyncedAt: new Date(),
      syncFailedAt: null,
    };
  }

  /** A source that said nothing about offers leaves the stored ones be. */
  private async replaceStreamingOffers(
    mediaItemId: string,
    offers: ProviderStreamingOffer[] | undefined,
  ): Promise<void> {
    if (!offers) return;
    await this.prisma.$transaction([
      this.prisma.mediaStreamingOffer.deleteMany({ where: { mediaItemId } }),
      this.prisma.mediaStreamingOffer.createMany({
        data: offers.map((offer) => ({ mediaItemId, ...offer })),
      }),
    ]);
  }
}

function seasonFields(season: ProviderSeason) {
  return {
    title: season.title,
    overview: season.overview,
    coverUrl: season.coverUrl,
    airDate: season.airDate ? new Date(season.airDate) : null,
    voteAverage: season.voteAverage,
  };
}
