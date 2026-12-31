import {
  type PagedResult,
  PODCAST_SORT_KEYS,
  type PodcastBacklogFilter,
  type PodcastSortKey,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import {
  Domain,
  type PodcastSource,
  PodcastStatus,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { PodcastEntry, Prisma } from "@prisma/client";
import { toDateOrNull } from "../common/date.util";
import { parseEnumList } from "../common/parse-enum-param.util";
import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { compareTitles } from "../common/sort.util";
import { EventsGateway } from "../events/events.gateway";
import { ListItemService } from "../lists/list-item.service";
import { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import {
  addToList,
  applyBulkUpdate,
  assertBulkUpdate,
  bulkDeleteEntries,
  bulkTargetWhere,
  filterBatchQuery,
  splitBatch,
} from "../work/bulk-entries.util";
import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import {
  assertEntryOwnership,
  type ListEntriesFilters,
  listEntryPage,
  nullableDateSort,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
  searchTerm,
  titleContains,
} from "../work/entry-lifecycle.util";
import {
  publishCompletionChange,
  publishStatusChange,
} from "../work/entry-publish.util";
import { EntryAddedEvent, EntryRemovedEvent } from "../work/entry.events";
import type { BulkUpdatePodcastEntriesBody } from "./dto/bulk-update-podcast-entries.dto";
import type { PodcastBacklogResponseDto } from "./dto/podcast-backlog-response.dto";
import type { PodcastDetailResponseDto } from "./dto/podcast-detail-response.dto";
import type {
  PodcastEntryResponseDto,
  PodcastEntryUpdateResponseDto,
  PodcastToListenResponseDto,
} from "./dto/podcast-entry-response.dto";
import { UpdatePodcastEntryDto } from "./dto/update-podcast-entry.dto";
import { UpsertPodcastEntryDto } from "./dto/upsert-podcast-entry.dto";
import {
  lastActivities,
  showsToListen,
  type WaitingEpisodes,
  waitingEpisodes,
} from "./podcast-backlog.queries";
import { mainCategories } from "./podcast-categories.util";
import { ENTRY_INCLUDE, toEntryDto, toMinutes } from "./podcast-entry.mapper";
import { PodcastItemService } from "./podcast-item.service";

const PODCAST_STATUS_SORT_ORDER = [
  "TO_LISTEN",
  "LISTENING",
  "LISTENED",
  "DROPPED",
] as const;

/** The shared list filters, plus the shows with episodes waiting. */
interface PodcastListFilters extends ListEntriesFilters {
  backlog?: PodcastBacklogFilter;
}

const PODCAST_ROW_SELECT = {
  id: true,
  podcastItemId: true,
  status: true,
  podcastItem: { select: { title: true, author: true } },
} satisfies Prisma.PodcastEntrySelect;

/** What ranking a podcast entry reads. */
type PodcastRow = Prisma.PodcastEntryGetPayload<{
  select: typeof PODCAST_ROW_SELECT;
}> & { rating: number | null; waiting?: WaitingEpisodes; activityAt?: Date };

/** The sorts on a stored column, which Postgres pages itself. */
type PodcastSqlSort = "added" | "finished" | "started" | "latest";

// Unset dates go last in the natural (newest first) order.
const PODCAST_SQL_SORTS: Record<
  PodcastSqlSort,
  (asc: boolean) => Prisma.PodcastEntryOrderByWithRelationInput[]
> = {
  added: (asc) => [{ createdAt: asc ? "asc" : "desc" }],
  finished: (asc) => [{ finishedAt: nullableDateSort(asc) }],
  started: (asc) => [{ startedAt: nullableDateSort(asc) }],
  latest: (asc) => [
    { podcastItem: { latestEpisodeAt: nullableDateSort(asc) } },
  ],
};

// Base comparator per criterion (its natural order); `order: "asc"` negates it.
function comparePodcastEntries(
  sort: Exclude<PodcastSortKey, PodcastSqlSort>,
  a: PodcastRow,
  b: PodcastRow,
  locale: string | undefined,
): number {
  switch (sort) {
    // Level shows keep the order their rows come in: the latest active first.
    case "waiting":
      return (b.waiting?.count ?? 0) - (a.waiting?.count ?? 0);
    case "waitingTime":
      return (b.waiting?.minutes ?? 0) - (a.waiting?.minutes ?? 0);
    case "activity":
      return Number(b.activityAt) - Number(a.activityAt);
    case "title":
      return compareTitles(a.podcastItem.title, b.podcastItem.title, locale);
    case "author":
      return compareTitles(
        a.podcastItem.author ?? "",
        b.podcastItem.author ?? "",
        locale,
      );
    case "rating":
      return (b.rating ?? -1) - (a.rating ?? -1);
    case "status":
      return (
        PODCAST_STATUS_SORT_ORDER.indexOf(a.status) -
        PODCAST_STATUS_SORT_ORDER.indexOf(b.status)
      );
  }
}

@Injectable()
export class PodcastLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly podcastItems: PodcastItemService,
    private readonly ratings: RatingService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListItemService,
  ) {}

  /**
   * Tells gamification and social what a write did (docs/adr/0004): the
   * status change always, and the show becoming listened to or no longer so.
   */
  private async publishWrite(
    userId: string,
    entry: {
      id: string;
      podcastItemId: string;
      status: string;
      favorite: boolean;
    },
    before: { status: string; favorite: boolean } | null,
  ): Promise<void> {
    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.PODCASTS,
        targetType: WorkTargetType.PODCAST,
        targetId: entry.podcastItemId,
      },
      before,
      entry,
    );
    await publishCompletionChange(
      this.eventBus,
      { userId, domain: Domain.PODCASTS, entryId: entry.id },
      before?.status === PodcastStatus.LISTENED,
      entry.status === PodcastStatus.LISTENED,
    );
  }

  /** First touch of a show persists it (on-demand cache), then upserts the entry. */
  async upsertEntry(
    userId: string,
    dto: UpsertPodcastEntryDto,
  ): Promise<PodcastEntryResponseDto> {
    const { id: podcastItemId } = await this.podcastItems.upsertFromSource(
      dto.source,
      dto.sourceId,
    );
    const where = { userId_podcastItemId: { userId, podcastItemId } };
    const before = await this.prisma.podcastEntry.findUnique({ where });
    const changes = {
      status: dto.status,
      notes: dto.notes,
      favorite: dto.favorite,
      ...statusDates(dto.status, before),
    };
    const entry = await retryAfterUniqueRace(() =>
      this.prisma.podcastEntry.upsert({
        where,
        update: changes,
        create: { userId, podcastItemId, ...changes },
        include: ENTRY_INCLUDE,
      }),
    );

    if (before === null) {
      const count = await this.prisma.podcastEntry.count({ where: { userId } });
      await this.eventBus.emitAsync(
        EntryAddedEvent.NAME,
        new EntryAddedEvent(userId, Domain.PODCASTS, entry.id, count === 1),
      );
    }

    await this.publishWrite(userId, entry, before);
    return this.afterWrite(userId, entry, dto.rating);
  }

  async updateEntry(
    userId: string,
    entryId: string,
    dto: UpdatePodcastEntryDto,
  ): Promise<PodcastEntryUpdateResponseDto> {
    const before = await this.assertEntryOwnership(userId, entryId);
    const entry = await this.prisma.podcastEntry.update({
      where: { id: entryId },
      data: {
        status: dto.status,
        notes: dto.notes,
        favorite: dto.favorite,
        ...statusDates(dto.status, before),
        ...(dto.startedAt === undefined
          ? {}
          : { startedAt: toDateOrNull(dto.startedAt) }),
        ...(dto.finishedAt === undefined
          ? {}
          : { finishedAt: toDateOrNull(dto.finishedAt) }),
        ...(dto.countMissed && { resumedAt: null }),
        ...(dto.episodeAlertsEnabled === undefined
          ? {}
          : {
              episodeAlertsAt: dto.episodeAlertsEnabled
                ? (before.episodeAlertsAt ?? new Date())
                : null,
            }),
      },
      include: ENTRY_INCLUDE,
    });

    await this.publishWrite(userId, entry, before);
    const resumed = entry.resumedAt?.getTime() !== before.resumedAt?.getTime();
    const [updated, episodesSetAside] = await Promise.all([
      this.afterWrite(userId, entry, dto.rating),
      resumed && entry.resumedAt ? this.countMissed(entry, entry.resumedAt) : 0,
    ]);
    return { ...updated, episodesSetAside };
  }

  /** The episodes that came out while a show was left aside, still unheard. */
  private countMissed(entry: PodcastEntry, resumedAt: Date): Promise<number> {
    return this.prisma.podcastEpisode.count({
      where: {
        podcastItemId: entry.podcastItemId,
        type: { not: "TRAILER" },
        publishedAt: { gte: entry.startedAt ?? entry.createdAt, lt: resumedAt },
        listens: { none: { userId: entry.userId } },
      },
    });
  }

  private async afterWrite(
    userId: string,
    entry: Parameters<typeof toEntryDto>[0],
    rating: number | null | undefined,
  ): Promise<PodcastEntryResponseDto> {
    if (rating !== undefined) {
      await this.ratings.setRating(
        userId,
        WorkTargetType.PODCAST,
        entry.podcastItemId,
        rating,
      );
    }

    // Two of the onboarding checklist's steps (see MusicLibraryService).
    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);
    return this.withRating(userId, entry);
  }

  private async withRating(
    userId: string,
    entry: Parameters<typeof toEntryDto>[0],
  ): Promise<PodcastEntryResponseDto> {
    const [rating, waiting] = await Promise.all([
      this.ratings.getRating(
        userId,
        WorkTargetType.PODCAST,
        entry.podcastItemId,
      ),
      waitingEpisodes(this.prisma, userId, [entry.id]),
    ]);
    return toEntryDto(entry, rating, waiting.get(entry.id));
  }

  async listEntries(
    userId: string,
    filters: PodcastListFilters,
  ): Promise<PagedResult<PodcastEntryResponseDto>> {
    const where = await this.listWhere(userId, filters);
    const ratingsOf = (podcastItemIds: string[]) =>
      this.ratings.getRatings(userId, WorkTargetType.PODCAST, podcastItemIds);

    return listEntryPage(filters, {
      sortKeys: PODCAST_SORT_KEYS,
      defaultSort: "added",
      compare: comparePodcastEntries,
      sqlSorts: PODCAST_SQL_SORTS,
      sqlPage: async (orderBy, skip, take) => {
        const [page, total] = await Promise.all([
          this.prisma.podcastEntry.findMany({
            where,
            orderBy: [...orderBy, ...RECENTLY_UPDATED_FIRST],
            skip,
            take,
            select: { id: true },
          }),
          this.prisma.podcastEntry.count({ where }),
        ]);
        return { ids: page.map((e) => e.id), total };
      },
      rows: async (sort): Promise<PodcastRow[]> => {
        const rows = await this.prisma.podcastEntry.findMany({
          where,
          orderBy: RECENTLY_UPDATED_FIRST,
          select: PODCAST_ROW_SELECT,
        });
        const ratings =
          sort === "rating"
            ? await ratingsOf(rows.map((r) => r.podcastItemId))
            : new Map<string, number>();
        const ranked = rows.map((r) => ({
          ...r,
          rating: ratings.get(r.podcastItemId) ?? null,
        }));

        if (
          sort !== "waiting" &&
          sort !== "waitingTime" &&
          sort !== "activity"
        ) {
          return ranked;
        }

        const [waiting, activities] = await Promise.all([
          sort === "activity"
            ? new Map<string, WaitingEpisodes>()
            : waitingEpisodes(this.prisma, userId),
          lastActivities(this.prisma, userId),
        ]);
        return ranked
          .map((r) => ({
            ...r,
            waiting: waiting.get(r.id),
            activityAt: activities.get(r.id),
          }))
          .sort((a, b) => Number(b.activityAt) - Number(a.activityAt));
      },
      load: async (ids) => {
        const entries = await this.prisma.podcastEntry.findMany({
          where: { id: { in: ids } },
          include: ENTRY_INCLUDE,
        });
        const [ratings, waiting] = await Promise.all([
          ratingsOf(entries.map((e) => e.podcastItemId)),
          waitingEpisodes(this.prisma, userId, ids),
        ]);
        return entries.map((e) =>
          toEntryDto(
            e,
            ratings.get(e.podcastItemId) ?? null,
            waiting.get(e.id),
          ),
        );
      },
    });
  }

  /** The shows with an episode waiting, the freshest one first. */
  async listToListen(userId: string): Promise<PodcastToListenResponseDto[]> {
    const waiting = await showsToListen(this.prisma, userId);
    const entries = await this.prisma.podcastEntry.findMany({
      where: { id: { in: waiting.map((show) => show.id) } },
      include: ENTRY_INCLUDE,
    });
    const ratings = await this.ratings.getRatings(
      userId,
      WorkTargetType.PODCAST,
      entries.map((e) => e.podcastItemId),
    );
    const byId = new Map(entries.map((e) => [e.id, e]));
    return waiting.flatMap((show) => {
      const entry = byId.get(show.id);
      return entry
        ? [
            {
              ...toEntryDto(
                entry,
                ratings.get(entry.podcastItemId) ?? null,
                show.waiting,
              ),
              latestEpisodeTitle: show.latestTitle,
              latestEpisodeDurationSec: show.latestDurationSec,
            },
          ]
        : [];
    });
  }

  /** How many entries each status pill stands for under the list's other filters. */
  async countStatuses(
    userId: string,
    filters: PodcastListFilters,
  ): Promise<EntryStatusCountResponseDto[]> {
    const byStatus = await this.prisma.podcastEntry.groupBy({
      by: ["status"],
      where: await this.listWhere(userId, { ...filters, statuses: [] }),
      _count: true,
    });
    return byStatus.map((row) => ({ status: row.status, count: row._count }));
  }

  /** What waits across the entries the list shows under the same filters. */
  async getBacklog(
    userId: string,
    filters: ListEntriesFilters,
  ): Promise<PodcastBacklogResponseDto> {
    const [waiting, listed] = await Promise.all([
      waitingEpisodes(this.prisma, userId),
      this.prisma.podcastEntry.findMany({
        where: this.entryWhere(userId, filters),
        select: { id: true },
      }),
    ]);
    const shows = listed.flatMap(({ id }) => waiting.get(id) ?? []);
    const timed = shows.filter((show) => show.minutes !== null);
    const total: WaitingEpisodes = {
      count: shows.reduce((sum, show) => sum + show.count, 0),
      minutes:
        timed.length > 0
          ? timed.reduce((sum, show) => sum + show.minutes!, 0)
          : null,
      estimated: shows.some((show) => show.estimated),
    };
    return {
      shows: shows.length,
      episodes: total.count,
      minutes: toMinutes(total),
      estimated: total.estimated,
    };
  }

  /**
   * Applies one change to every targeted entry, each through updateEntry
   * (or the list's addItem), so the side effects match a single update's.
   */
  async bulkUpdate(
    userId: string,
    dto: BulkUpdatePodcastEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkUpdate(dto);
    const rows = await this.prisma.podcastEntry.findMany({
      where: await this.bulkWhere(userId, dto),
      orderBy: RECENTLY_UPDATED_FIRST,
      ...filterBatchQuery(dto),
      select: { id: true, podcastItemId: true, status: true, favorite: true },
    });
    const { batch, next } = splitBatch(rows, dto);
    const result = await applyBulkUpdate(
      batch.map((e) => ({
        ...e,
        itemId: e.podcastItemId,
        ownershipStatus: "NONE",
        ownershipSource: null,
      })),
      dto,
      {
        update: (id, patch) =>
          this.updateEntry(userId, id, patch as UpdatePodcastEntryDto),
        addToList: (itemId, listId) =>
          addToList(this.lists, userId, listId, "PODCAST", itemId),
      },
    );
    return { ...result, next };
  }

  /** Removes every targeted entry, each through deleteEntry. */
  async bulkDelete(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return bulkDeleteEntries(
      target,
      async (batch) =>
        this.prisma.podcastEntry.findMany({
          where: await this.bulkWhere(userId, target),
          ...batch,
          select: { id: true },
        }),
      (entryId) => this.deleteEntry(userId, entryId),
    );
  }

  private async bulkWhere(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Promise<Prisma.PodcastEntryWhereInput> {
    const listed = await this.listWhere(userId, target.filters ?? {});
    return bulkTargetWhere(userId, target, () => listed);
  }

  /**
   * The entries a list shows. What waits is counted across the episodes, which
   * no Prisma filter can say: those entries are read first, then named.
   */
  private async listWhere(
    userId: string,
    { backlog, ...filters }: PodcastListFilters,
  ): Promise<Prisma.PodcastEntryWhereInput> {
    const where = this.entryWhere(userId, filters);
    if (!backlog) return where;
    const late = [...(await waitingEpisodes(this.prisma, userId)).keys()];
    return {
      AND: [
        where,
        backlog === "LATE"
          ? { id: { in: late } }
          : { status: PodcastStatus.LISTENING, id: { notIn: late } },
      ],
    };
  }

  private entryWhere(
    userId: string,
    filters: ListEntriesFilters,
  ): Prisma.PodcastEntryWhereInput {
    const q = searchTerm(filters);
    return {
      userId,
      status: filters.statuses?.length
        ? {
            in: parseEnumList(
              filters.statuses,
              Object.values(PodcastStatus),
              "status",
            ),
          }
        : undefined,
      favorite: filters.favorite ? true : undefined,
      podcastItem: q ? { title: titleContains(q) } : undefined,
    };
  }

  async getEntry(
    userId: string,
    entryId: string,
  ): Promise<PodcastEntryResponseDto> {
    return this.withRating(
      userId,
      await this.assertEntryOwnership(userId, entryId),
    );
  }

  /** `Review`/`Comment` point at the work, not the entry: cleaned up here. */
  async deleteEntry(userId: string, entryId: string): Promise<void> {
    const { podcastItemId } = await this.assertEntryOwnership(userId, entryId);
    // Read before the transaction deletes them: their XP goes with them.
    const [reviews, listens] = await Promise.all([
      this.prisma.review.findMany({
        where: { userId, targetId: podcastItemId },
        select: { id: true },
      }),
      this.prisma.podcastListen.findMany({
        where: { userId, episode: { podcastItemId } },
        select: { id: true },
      }),
    ]);

    await this.prisma.$transaction([
      ...polymorphicTargetCleanup(
        this.prisma,
        userId,
        [WorkTargetType.PODCAST],
        [podcastItemId],
      ),
      this.prisma.podcastListen.deleteMany({
        where: { userId, episode: { podcastItemId } },
      }),
      this.prisma.podcastEntry.delete({ where: { id: entryId } }),
    ]);

    await this.eventBus.emitAsync(
      EntryRemovedEvent.NAME,
      new EntryRemovedEvent(userId, Domain.PODCASTS, entryId, [
        { model: "PodcastEntry", ids: [entryId] },
        { model: "PodcastListen", ids: listens.map((l) => l.id) },
        { model: "Review", ids: reviews.map((r) => r.id) },
      ]),
    );
  }

  /** The show's page: catalogue metadata + the user's library state in one call. */
  async getPodcastDetail(
    userId: string,
    source: PodcastSource,
    sourceId: string,
  ): Promise<PodcastDetailResponseDto> {
    const { podcastItemId, details } = await this.podcastItems.getDetails(
      source,
      sourceId,
    );
    const entry = podcastItemId
      ? await this.prisma.podcastEntry.findUnique({
          where: { userId_podcastItemId: { userId, podcastItemId } },
          include: ENTRY_INCLUDE,
        })
      : null;

    return {
      ...details,
      genres: mainCategories(details.genres),
      commentTargetId: podcastItemId,
      entry: entry && (await this.withRating(userId, entry)),
    };
  }

  private assertEntryOwnership(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.podcastEntry.findUnique({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      }),
    );
  }
}

/**
 * A status dates its own milestone the first time it is reached. A show left
 * aside starts afresh when taken up again: what came out meanwhile would read
 * as hundreds late, and be told of. One finished goes on: a new season waits.
 */
function statusDates(
  status: PodcastStatus | undefined,
  before: PodcastEntry | null,
): Partial<
  Pick<
    PodcastEntry,
    "startedAt" | "finishedAt" | "resumedAt" | "episodeAlertsAt"
  >
> {
  const now = new Date();
  if (status === PodcastStatus.LISTENING && !before?.startedAt)
    return { startedAt: now };

  if (
    status === PodcastStatus.LISTENING &&
    (before?.status === PodcastStatus.DROPPED ||
      before?.status === PodcastStatus.TO_LISTEN)
  ) {
    return { resumedAt: now, episodeAlertsAt: before.episodeAlertsAt && now };
  }

  if (status === PodcastStatus.LISTENED && !before?.finishedAt)
    return { finishedAt: new Date() };
  return {};
}
