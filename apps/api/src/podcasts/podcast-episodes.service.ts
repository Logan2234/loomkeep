import { ErrorCode } from "@loomkeep/shared/catalog";
import type { EpisodeListenBatchAction } from "@loomkeep/shared/contracts";
import {
  PodcastEpisodeType,
  type PodcastSource,
  PodcastStatus,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import type { PodcastEntry, PodcastItem, Prisma } from "@prisma/client";
import { lockFor } from "../common/advisory-lock.util";
import { AppException } from "../common/app.exception";
import type { ParsedPage } from "../common/pagination.util";
import { PrismaService } from "../prisma/prisma.service";
import type {
  EpisodeListenRestoreBodyDto,
  EpisodeListensResponseDto,
  UndoEpisodeListensDto,
} from "./dto/episode-listens.dto";
import type {
  PodcastEpisodeResponseDto,
  PodcastEpisodesResponseDto,
} from "./dto/podcast-episode-response.dto";
import {
  type EpisodeWithListens,
  listensOf,
  toEpisodeDto,
  toPreviewEpisodeDto,
} from "./podcast-episode.mapper";
import { PodcastItemService } from "./podcast-item.service";
import { PodcastLibraryService } from "./podcast-library.service";

interface EpisodeFilters {
  page: ParsedPage;
  order: "asc" | "desc";
  unheard: boolean;
}

/** A show's episodes, and what a member listened to of them. */
@Injectable()
export class PodcastEpisodesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly podcastItems: PodcastItemService,
    private readonly library: PodcastLibraryService,
  ) {}

  /** The stored episodes, read from the source the first time; a preview for a show nobody tracks. */
  async listEpisodes(
    userId: string,
    source: PodcastSource,
    sourceId: string,
    { page, order, unheard }: EpisodeFilters,
  ): Promise<PodcastEpisodesResponseDto> {
    const itemOf = () =>
      this.prisma.podcastItem.findFirst({
        where: { externalIds: { some: { source, externalId: sourceId } } },
      });
    let item = await itemOf();

    if (!item) {
      const episodes = await this.podcastItems.previewEpisodes(sourceId);
      return {
        items: episodes.map(toPreviewEpisodeDto),
        hasMore: false,
        total: episodes.length,
        next: null,
        hasOlderEpisodes: false,
      };
    }

    if (!item.episodesSyncedAt) {
      await this.podcastItems.syncEpisodes(item, sourceId);
      item = (await itemOf()) ?? item;
    }

    const where: Prisma.PodcastEpisodeWhereInput = {
      podcastItemId: item.id,
      listens: unheard ? { none: { userId } } : undefined,
    };
    const [rows, total, entry] = await Promise.all([
      this.prisma.podcastEpisode.findMany({
        where,
        orderBy: [{ publishedAt: order }, { id: order }],
        skip: page.skip,
        take: page.take,
        include: listensOf(userId),
      }),
      this.prisma.podcastEpisode.count({ where }),
      this.prisma.podcastEntry.findUnique({
        where: { userId_podcastItemId: { userId, podcastItemId: item.id } },
      }),
    ]);

    return {
      items: rows.map(toEpisodeDto),
      hasMore: page.skip + rows.length < total,
      total,
      next: entry && (await this.nextEpisode(entry, item)),
      hasOlderEpisodes: item.hasOlderEpisodes,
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
    const next: EpisodeWithListens | null =
      await this.prisma.podcastEpisode.findFirst({
        where: {
          ...where,
          publishedAt: from ? { gte: from } : undefined,
          listens: { none: { userId } },
        },
        orderBy: [{ publishedAt: order }, { id: order }],
        include: listensOf(userId),
      });
    return next && toEpisodeDto(next);
  }

  /**
   * One action over the episodes picked: `listen` skips the ones already
   * heard, `relisten` the ones never heard, `unlisten` removes every listen.
   */
  async batchListens(
    userId: string,
    action: EpisodeListenBatchAction,
    episodeIds: string[],
  ): Promise<EpisodeListensResponseDto> {
    const ids = [...new Set(episodeIds)];
    const entry = await this.trackedShowOf(userId, ids);

    if (action === "unlisten") {
      const removed = await this.prisma.$transaction(async (tx) => {
        const listens = await tx.podcastListen.findMany({
          where: { userId, episodeId: { in: ids } },
        });
        await tx.podcastListen.deleteMany({
          where: { id: { in: listens.map((listen) => listen.id) } },
        });
        return listens;
      });
      return {
        createdIds: [],
        removed: removed.map((listen) => ({
          episodeId: listen.episodeId,
          listenedAt: listen.listenedAt?.toISOString() ?? null,
        })),
        started: false,
      };
    }

    const heard = { some: { userId } };
    return this.addListens(
      entry,
      {
        id: { in: ids },
        listens: action === "relisten" ? heard : { none: { userId } },
      },
      new Date(),
    );
  }

  /**
   * Everything out up to this episode, itself included, that isn't marked
   * yet. Left undated: a whole past heard today would be false.
   */
  async listenThrough(
    userId: string,
    episodeId: string,
  ): Promise<EpisodeListensResponseDto> {
    const entry = await this.trackedShowOf(userId, [episodeId]);
    const { publishedAt } = await this.prisma.podcastEpisode.findUniqueOrThrow({
      where: { id: episodeId },
      select: { publishedAt: true },
    });
    return this.addListens(
      entry,
      {
        podcastItemId: entry.podcastItemId,
        publishedAt: { lte: publishedAt },
        listens: { none: { userId } },
      },
      null,
    );
  }

  private async addListens(
    entry: PodcastEntry,
    where: Prisma.PodcastEpisodeWhereInput,
    listenedAt: Date | null,
  ): Promise<EpisodeListensResponseDto> {
    const { userId } = entry;
    const created = await this.prisma.$transaction(async (tx) => {
      // A double tap: the second one finds the episodes already heard.
      await lockFor(tx, userId, entry.podcastItemId);
      const episodes = await tx.podcastEpisode.findMany({
        where,
        select: { id: true },
      });
      return tx.podcastListen.createManyAndReturn({
        data: episodes.map(({ id }) => ({ userId, episodeId: id, listenedAt })),
        select: { id: true },
      });
    });
    const started =
      created.length > 0 && entry.status === PodcastStatus.TO_LISTEN;

    if (started) {
      await this.library.updateEntry(userId, entry.id, {
        status: PodcastStatus.LISTENING,
      });
    }

    return {
      createdIds: created.map((listen) => listen.id),
      removed: [],
      started,
    };
  }

  /**
   * Takes an action back: the listens it created go, those it removed return
   * with their dates.
   */
  async undoListens(
    userId: string,
    { deleteListenIds = [], restore = [] }: UndoEpisodeListensDto,
  ): Promise<void> {
    if (restore.length > 0) {
      await this.trackedShowOf(userId, [
        ...new Set(restore.map((listen) => listen.episodeId)),
      ]);
      assertNotAhead(restore);
    }

    await this.prisma.$transaction([
      this.prisma.podcastListen.deleteMany({
        where: { userId, id: { in: deleteListenIds } },
      }),
      this.prisma.podcastListen.createMany({
        data: restore.map(({ episodeId, listenedAt }) => ({
          userId,
          episodeId,
          // Null stays null: a missing value would take the column's now().
          listenedAt: listenedAt ? new Date(listenedAt) : null,
        })),
      }),
    ]);
  }

  /**
   * The member's entry of the one show these episodes are from. No entry is
   * a 403, never an implicit "track it for them" (see assertMediaOwnership).
   */
  private async trackedShowOf(
    userId: string,
    episodeIds: string[],
  ): Promise<PodcastEntry> {
    const [shows, found] = await Promise.all([
      this.prisma.podcastEpisode.findMany({
        where: { id: { in: episodeIds } },
        distinct: ["podcastItemId"],
        select: { podcastItemId: true },
      }),
      this.prisma.podcastEpisode.count({ where: { id: { in: episodeIds } } }),
    ]);

    if (shows.length !== 1 || found !== episodeIds.length) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.LibraryEpisodeNotFound,
      );
    }

    const entry = await this.prisma.podcastEntry.findUnique({
      where: { userId_podcastItemId: { userId, ...shows[0] } },
    });

    if (!entry) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.LibraryEntryForbidden,
      );
    }

    return entry;
  }
}

function assertNotAhead(restore: EpisodeListenRestoreBodyDto[]): void {
  const now = new Date();

  if (
    restore.some(({ listenedAt }) => listenedAt && new Date(listenedAt) > now)
  ) {
    throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.ValidationFailed);
  }
}
