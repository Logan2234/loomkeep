import type { MusicSource } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import type { MusicItem } from "@prisma/client";
import { isCatalogFresh } from "../common/catalog-sync.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { PrismaService } from "../prisma/prisma.service";
import type { MusicDetails } from "./dto/music-detail-response.dto";
import type { MusicSummaryResponseDto } from "./dto/music-summary-response.dto";
import type {
  MusicCatalogProvider,
  ProviderMusicDetails,
} from "./providers/music-provider.types";
import { MusicBrainzProvider } from "./providers/musicbrainz.provider";

// A cached album referenced by users is refreshed at most once a day.

@Injectable()
export class MusicItemService {
  private readonly logger = new Logger(MusicItemService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly musicBrainzProvider: MusicBrainzProvider,
  ) {}

  /** MusicBrainz is the only source today. */
  providerFor(): MusicCatalogProvider {
    return this.musicBrainzProvider;
  }

  async search(query: string): Promise<MusicSummaryResponseDto[]> {
    return this.musicBrainzProvider.search(query).catch((err) => {
      this.logger.warn("MusicBrainz search failed", err);
      return [];
    });
  }

  /** Live details straight from the provider — nothing is persisted. */
  async getLiveDetails(
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicDetails> {
    const details = await this.providerFor().getDetails(sourceId);
    return {
      ...details.summary,
      genres: details.genres,
      albumType: details.albumType,
      trackCount: details.trackCount,
      releaseDate: details.releaseDate,
      releaseDatePrecision: details.releaseDatePrecision,
      sameArtistAlbums: details.sameArtistAlbums,
      tags: details.tags,
      disambiguation: details.disambiguation,
      externalLinks: details.externalLinks,
      listenLinks: details.listenLinks,
      label: details.label,
      catalogNumber: details.catalogNumber,
      tracks: details.tracks,
      totalDurationMs: details.totalDurationMs,
      extraCoverImages: details.extraCoverImages,
    };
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
      details = await this.providerFor().getDetails(sourceId);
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

    const details = await this.providerFor().getDetails(sourceId);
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
      data: this.baseFields(details),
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
      genres: details.genres,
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
          }),
    };
  }
}
