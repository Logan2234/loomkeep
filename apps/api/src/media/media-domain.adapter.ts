import { WorkTargetType, type CatalogSource } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { toCsv } from "../common/csv.util";
import {
  CANONICAL_EXTERNAL_ID_SELECT,
  canonicalExternalId,
  toExternalIdDtos,
} from "../common/external-id.util";
import { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import type { DomainAdapter, LibraryRow } from "../work/domain-adapter";
import { csvDate } from "../work/entry-export.util";
import { itemHref } from "../work/item-href.util";
import { bucketizeEntryStatus } from "../work/status-bucket.util";
import type { DataExportEntry, DataExportWatch } from "./media-export.types";
import { LOCALIZED_TITLE_SELECT, localizedTitle } from "./media-title.queries";
import { announcedEpisodes, entryStatus } from "./status.util";

/** The media library, as the modules that read every domain see it. */
@Injectable()
export class MediaDomainAdapter implements DomainAdapter<"MEDIA"> {
  readonly domain = "MEDIA";
  readonly reviewTargetType = WorkTargetType.MEDIA;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ratings: RatingService,
  ) {}

  countEntries(userId: string): Promise<number> {
    return this.prisma.mediaEntry.count({ where: { userId } });
  }

  async libraryRows(userId: string): Promise<LibraryRow[]> {
    const entries = await this.prisma.mediaEntry.findMany({
      where: { userId },
      select: {
        status: true,
        watchedEpisodes: true,
        rewatchStartedAt: true,
        favorite: true,
        ownershipStatus: true,
        user: { select: { locale: true } },
        mediaItem: {
          select: {
            id: true,
            status: true,
            episodeCount: true,
            ...LOCALIZED_TITLE_SELECT,
            coverUrl: true,
            releaseDate: true,
            type: true,
            ...CANONICAL_EXTERNAL_ID_SELECT,
          },
        },
      },
    });

    const announced = await announcedEpisodes(this.prisma, userId);

    return entries.map((e) => ({
      bucket: bucketizeEntryStatus(entryStatus(e, announced)),
      favorite: e.favorite,
      ownershipStatus: e.ownershipStatus,
      releaseDate: e.mediaItem.releaseDate,
      itemId: e.mediaItem.id,
      title: localizedTitle(e.mediaItem, e.user.locale),
      imageUrl: e.mediaItem.coverUrl,
      // The one domain whose route carries the item's type as well.
      href: itemHref("MEDIA", e.mediaItem),
    }));
  }

  async itemTitles(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const items = await this.prisma.mediaItem.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true },
    });
    return new Map(items.map((i) => [i.id, i.title]));
  }

  async exportEntries(userId: string): Promise<{
    library: DataExportEntry[];
    episodeWatches: DataExportWatch[];
  }> {
    const [entries, watches] = await Promise.all([
      this.prisma.mediaEntry.findMany({
        where: { userId },
        include: {
          mediaItem: { include: { externalIds: true } },
          replays: { orderBy: { finishedAt: { sort: "asc", nulls: "first" } } },
          rewatches: {
            orderBy: { finishedAt: { sort: "asc", nulls: "first" } },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.episodeWatch.findMany({
        where: { userId },
        include: {
          episode: {
            include: {
              season: {
                include: { mediaItem: { include: { externalIds: true } } },
              },
            },
          },
        },
        orderBy: { watchedAt: "asc" },
      }),
    ]);
    // Ratings live in Review; project them back into the export.
    const ratings = await this.ratings.getRatings(
      userId,
      WorkTargetType.MEDIA,
      entries.map((e) => e.mediaItemId),
    );

    const announced = await announcedEpisodes(this.prisma, userId);

    return {
      library: entries.map((entry) => ({
        media: {
          type: entry.mediaItem.type,
          title: entry.mediaItem.title,
          canonicalSource: entry.mediaItem.canonicalSource as CatalogSource,
          sourceId: canonicalExternalId(
            entry.mediaItem,
            entry.mediaItem.externalIds,
          ),
          externalIds: toExternalIdDtos(entry.mediaItem.externalIds),
        },
        status: entryStatus(entry, announced),
        rating: ratings.get(entry.mediaItemId) ?? null,
        notes: entry.notes,
        favorite: entry.favorite,
        startedAt: entry.startedAt?.toISOString() ?? null,
        finishedAt: entry.finishedAt?.toISOString() ?? null,
        firstFinishedAt: entry.firstFinishedAt?.toISOString() ?? null,
        createdAt: entry.createdAt.toISOString(),
        replays: [...entry.replays, ...entry.rewatches].map(
          (replay) => replay.finishedAt?.toISOString() ?? null,
        ),
      })),
      episodeWatches: watches.map((watch) => {
        const media = watch.episode.season.mediaItem;
        return {
          media: {
            type: media.type,
            title: media.title,
            sourceId: canonicalExternalId(media, media.externalIds),
          },
          seasonNumber: watch.episode.season.number,
          episodeNumber: watch.episode.number,
          episodeTitle: watch.episode.title,
          watchedAt: watch.watchedAt?.toISOString() ?? null,
        };
      }),
    };
  }

  async exportCsv(userId: string): Promise<string> {
    const entries = await this.prisma.mediaEntry.findMany({
      where: { userId },
      include: { mediaItem: true },
      orderBy: { createdAt: "asc" },
    });
    const ratings = await this.ratings.getRatings(
      userId,
      WorkTargetType.MEDIA,
      entries.map((e) => e.mediaItemId),
    );

    const announced = await announcedEpisodes(this.prisma, userId);
    return toCsv([
      [
        "Title",
        "Type",
        "Status",
        "Rating",
        "Notes",
        "Favorite",
        "Started At",
        "Finished At",
        "Ownership Status",
        "Ownership Source",
        "Release Date",
        "Genres",
      ],
      ...entries.map((e) => [
        e.mediaItem.title,
        e.mediaItem.type,
        entryStatus(e, announced),
        ratings.get(e.mediaItemId) ?? null,
        e.notes,
        e.favorite ? "true" : "false",
        csvDate(e.startedAt),
        csvDate(e.finishedAt),
        e.ownershipStatus,
        e.ownershipSource,
        csvDate(e.mediaItem.releaseDate),
        e.mediaItem.genres.join("; "),
      ]),
    ]);
  }
}
