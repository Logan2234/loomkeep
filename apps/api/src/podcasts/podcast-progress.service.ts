import {
  PodcastEpisodeType,
  type PodcastSource,
  PodcastStatus,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import type { PodcastEntry, PodcastItem, Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { PodcastEpisodeResponseDto } from "./dto/podcast-episode-response.dto";
import type { PodcastProgressResponseDto } from "./dto/podcast-progress-response.dto";
import { waitingEpisodes } from "./podcast-backlog.queries";
import { toMinutes } from "./podcast-entry.mapper";
import {
  activityOf,
  type EpisodeWithActivity,
  toEpisodeDto,
} from "./podcast-episode.mapper";
import { PodcastItemService, PREVIEW_EPISODES } from "./podcast-item.service";
import { episodeProgress, showListenTotals } from "./podcast-listens.queries";

/** The most bars a wide screen draws. */
const WAVE_EPISODES = 100;

/** Where a member stands in a show: what its page opens with. */
@Injectable()
export class PodcastProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly podcastItems: PodcastItemService,
  ) {}

  async getProgress(
    userId: string,
    source: PodcastSource,
    sourceId: string,
  ): Promise<PodcastProgressResponseDto> {
    const item = await this.podcastItems.withEpisodes(source, sourceId);
    if (!item) return this.previewProgress(sourceId);

    const [newest, progress, listens, entry] = await Promise.all([
      this.prisma.podcastEpisode.findMany({
        where: {
          podcastItemId: item.id,
          type: { not: PodcastEpisodeType.TRAILER },
        },
        orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
        take: WAVE_EPISODES + 1,
        select: {
          id: true,
          title: true,
          publishedAt: true,
          durationSec: true,
          listens: { where: { userId }, select: { id: true }, take: 1 },
        },
      }),
      episodeProgress(this.prisma, userId, [item.id]),
      showListenTotals(this.prisma, userId, item.id),
      this.prisma.podcastEntry.findUnique({
        where: { userId_podcastItemId: { userId, podcastItemId: item.id } },
        include: { _count: { select: { favoriteEpisodes: true } } },
      }),
    ]);
    const [next, waiting] = await Promise.all([
      entry && this.nextEpisode(entry, item),
      entry &&
        waitingEpisodes(this.prisma, userId, [entry.id]).then((shows) =>
          shows.get(entry.id),
        ),
    ]);
    const lateFrom =
      entry?.status === PodcastStatus.LISTENING
        ? (entry.startedAt ?? entry.createdAt)
        : null;
    // A show without an episode has no row.
    const { heard, total } = progress.get(item.id) ?? {
      heard: 0,
      total: item.hasOlderEpisodes ? null : 0,
    };

    return {
      wave: newest
        .slice(0, WAVE_EPISODES)
        .reverse()
        .map(({ listens: own, publishedAt, ...episode }) => ({
          ...episode,
          publishedAt: publishedAt.toISOString(),
          heard: own.length > 0,
          waiting:
            own.length === 0 && lateFrom !== null && publishedAt >= lateFrom,
        })),
      hasEarlier: newest.length > WAVE_EPISODES || item.hasOlderEpisodes,
      total,
      next,
      episodesToListen: waiting?.count ?? 0,
      waitingMin: toMinutes(waiting),
      waitingEstimated: waiting?.estimated ?? false,
      heard,
      listenedMin: Math.round(listens.seconds / 60),
      favorites: entry?._count.favoriteEpisodes ?? 0,
    };
  }

  /** A show nobody tracks: only the few episodes a preview reads are known. */
  private async previewProgress(
    sourceId: string,
  ): Promise<PodcastProgressResponseDto> {
    const episodes = await this.podcastItems.previewEpisodes(sourceId);
    return {
      wave: episodes
        .filter((episode) => episode.type !== PodcastEpisodeType.TRAILER)
        .toReversed()
        .map(({ guid, title, publishedAt, durationSec }) => ({
          id: guid,
          title,
          publishedAt: publishedAt.toISOString(),
          durationSec,
          heard: false,
          waiting: false,
        })),
      hasEarlier: episodes.length >= PREVIEW_EPISODES,
      total: episodes.length >= PREVIEW_EPISODES ? null : episodes.length,
      next: null,
      episodesToListen: 0,
      waitingMin: null,
      waitingEstimated: false,
      heard: 0,
      listenedMin: 0,
      favorites: 0,
    };
  }

  /**
   * What to hear next. A serial show goes on from the last episode heard, in
   * order; any other offers its newest one, among those out since the member
   * follows it once they have begun.
   */
  private async nextEpisode(
    entry: PodcastEntry,
    item: PodcastItem,
  ): Promise<PodcastEpisodeResponseDto | null> {
    if (
      entry.status !== PodcastStatus.TO_LISTEN &&
      entry.status !== PodcastStatus.LISTENING
    ) {
      return null;
    }

    const { userId } = entry;
    const where = {
      podcastItemId: item.id,
      type: { not: PodcastEpisodeType.TRAILER },
    } satisfies Prisma.PodcastEpisodeWhereInput;
    const last = await this.prisma.podcastEpisode.findFirst({
      where: { ...where, listens: { some: { userId } } },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      select: { publishedAt: true },
    });
    const from = item.serial
      ? last?.publishedAt
      : last && (entry.startedAt ?? entry.createdAt);
    const order = item.serial ? "asc" : "desc";
    const next: EpisodeWithActivity | null =
      await this.prisma.podcastEpisode.findFirst({
        where: {
          ...where,
          publishedAt: from ? { gte: from } : undefined,
          listens: { none: { userId } },
        },
        orderBy: [{ publishedAt: order }, { id: order }],
        include: activityOf(userId),
      });
    return next && toEpisodeDto(next);
  }
}
