import { type PodcastSource, WorkTargetType } from "@loomkeep/shared/enums";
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
import { bucketizePodcastStatus } from "../work/status-bucket.util";
import { podcastCoverUrl } from "./podcast-cover.util";
import type {
  DataExportPodcastEntry,
  DataExportPodcastListen,
} from "./podcast-export.types";

/** The podcast library, as the modules that read every domain see it. */
@Injectable()
export class PodcastsDomainAdapter implements DomainAdapter<"PODCASTS"> {
  readonly domain = "PODCASTS";
  readonly reviewTargetType = WorkTargetType.PODCAST;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ratings: RatingService,
  ) {}

  countEntries(userId: string): Promise<number> {
    return this.prisma.podcastEntry.count({ where: { userId } });
  }

  async libraryRows(userId: string): Promise<LibraryRow[]> {
    const entries = await this.prisma.podcastEntry.findMany({
      where: { userId },
      select: {
        status: true,
        favorite: true,
        podcastItem: {
          select: {
            id: true,
            title: true,
            coverUrl: true,
            ...CANONICAL_EXTERNAL_ID_SELECT,
          },
        },
      },
    });

    return entries.map((e) => ({
      bucket: bucketizePodcastStatus(e.status),
      favorite: e.favorite,
      ownershipStatus: null,
      releaseDate: null,
      itemId: e.podcastItem.id,
      title: e.podcastItem.title,
      imageUrl: podcastCoverUrl(e.podcastItem.coverUrl),
      href: itemHref("PODCASTS", e.podcastItem),
    }));
  }

  async itemTitles(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const items = await this.prisma.podcastItem.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true },
    });
    return new Map(items.map((i) => [i.id, i.title]));
  }

  async exportEntries(userId: string): Promise<{
    podcasts: DataExportPodcastEntry[];
    podcastListens: DataExportPodcastListen[];
  }> {
    const [{ entries, ratings }, listens] = await Promise.all([
      this.entriesWithRatings(userId),
      this.prisma.podcastListen.findMany({
        where: { userId },
        include: {
          episode: {
            include: { podcastItem: { include: { externalIds: true } } },
          },
        },
        orderBy: { listenedAt: "asc" },
      }),
    ]);

    return {
      podcasts: entries.map((entry) => ({
        podcast: {
          title: entry.podcastItem.title,
          author: entry.podcastItem.author,
          canonicalSource: entry.podcastItem.canonicalSource as PodcastSource,
          sourceId: canonicalExternalId(
            entry.podcastItem,
            entry.podcastItem.externalIds,
          ),
          externalIds: toExternalIdDtos(entry.podcastItem.externalIds),
        },
        status: entry.status,
        rating: ratings.get(entry.podcastItemId) ?? null,
        notes: entry.notes,
        favorite: entry.favorite,
        favoriteEpisodes: entry.favoriteEpisodes.map(
          ({ episode }) => episode.title,
        ),
        startedAt: entry.startedAt?.toISOString() ?? null,
        resumedAt: entry.resumedAt?.toISOString() ?? null,
        finishedAt: entry.finishedAt?.toISOString() ?? null,
        createdAt: entry.createdAt.toISOString(),
      })),
      podcastListens: listens.map(({ episode, listenedAt }) => ({
        podcast: {
          title: episode.podcastItem.title,
          sourceId: canonicalExternalId(
            episode.podcastItem,
            episode.podcastItem.externalIds,
          ),
        },
        episodeGuid: episode.guid,
        episodeTitle: episode.title,
        episodePublishedAt: episode.publishedAt.toISOString(),
        listenedAt: listenedAt?.toISOString() ?? null,
      })),
    };
  }

  async exportCsv(userId: string): Promise<string> {
    const { entries, ratings } = await this.entriesWithRatings(userId);

    return toCsv([
      [
        "Title",
        "Author",
        "Status",
        "Rating",
        "Notes",
        "Favorite",
        "Started At",
        "Finished At",
        "Categories",
      ],
      ...entries.map((e) => [
        e.podcastItem.title,
        e.podcastItem.author,
        e.status,
        ratings.get(e.podcastItemId) ?? null,
        e.notes,
        e.favorite ? "true" : "false",
        csvDate(e.startedAt),
        csvDate(e.finishedAt),
        e.podcastItem.genres.join("; "),
      ]),
    ]);
  }

  private async entriesWithRatings(userId: string) {
    const entries = await this.prisma.podcastEntry.findMany({
      where: { userId },
      include: {
        podcastItem: { include: { externalIds: true } },
        favoriteEpisodes: {
          orderBy: { createdAt: "asc" },
          select: { episode: { select: { title: true } } },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    const ratings = await this.ratings.getRatings(
      userId,
      WorkTargetType.PODCAST,
      entries.map((e) => e.podcastItemId),
    );
    return { entries, ratings };
  }
}
