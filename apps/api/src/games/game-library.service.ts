import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  GAME_SORT_KEYS,
  type GameSortKey,
  type PagedResult,
  RealtimeEvent,
  SESSION_FILTER_PAUSED,
} from "@loomkeep/shared/contracts";
import {
  Domain,
  GameOwnershipStatus,
  type GameSource,
  GameStatus,
  TrackingCycleStatus,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { GameStatus as DbGameStatus, Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { toDateOrNull, utcDateKey } from "../common/date.util";
import { compareReleases, compareTitles, timeMs } from "../common/sort.util";
import { EventsGateway } from "../events/events.gateway";
import {
  addToList,
  afterCursor,
  applyBulkUpdate,
  applyToEntries,
  assertBulkTarget,
  assertBulkUpdate,
  filterBatchQuery,
  splitBatch,
} from "../work/bulk-entries.util";
import type { ListEntriesFilters } from "../work/entry-lifecycle.util";
import {
  assertEntryOwnership,
  listEntryPage,
  pausedStatusClause,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
  searchTerm,
  titleContains,
  typedFinishOf,
} from "../work/entry-lifecycle.util";
import {
  CycleCompletionChangedEvent,
  EntryAddedEvent,
  EntryRemovedEvent,
  EntryStatusChangedEvent,
  SagaCompletedEvent,
} from "../work/entry.events";

import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { ListService } from "../lists/list.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import type { PileSummaryResponseDto } from "../stats/dto/pile-summary-response.dto";
import {
  GAME_PILE_STATUSES,
  gamePileItem,
  summarizePile,
} from "../stats/pile.util";
import { AgeGateService } from "../users/age-gate.service";
import { filterAdultContent } from "../users/age.util";
import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import {
  isLoanActive,
  LOAN_INCLUDE,
  loanFields,
  loanUpdate,
  loanWhere,
  ownershipSourceUpdate,
} from "../work/entry-loan.util";
import { SessionRemovedEvent } from "../work/session.events";
import type { BulkUpdateGameEntriesBody } from "./dto/bulk-update-game-entries.dto";
import type { GameDetailResponseDto } from "./dto/game-detail-response.dto";
import type { GameEntryResponseDto } from "./dto/game-entry-response.dto";
import type { GameItemResponseDto } from "./dto/game-item-response.dto";
import { UpdateGameEntryDto } from "./dto/update-game-entry.dto";
import { UpsertGameEntryDto } from "./dto/upsert-game-entry.dto";
import { toGameItemDto } from "./game-item.mapper";
import { GameItemService } from "./game-item.service";
import { toPlaythroughDto } from "./game-playthrough.mapper";
import { assertGameReleased, isGameItemUpcoming } from "./game-release.util";
import { GameSagaService } from "./game-saga.service";

// Entries always need the game + its external IDs (canonical sourceId), plus
// its playthrough history, most recent first.
const ENTRY_INCLUDE = {
  gameItem: { include: { externalIds: true } },
  ...LOAN_INCLUDE,
  playthroughs: {
    orderBy: { number: "desc" },
    include: { _count: { select: { sessions: true } } },
  },
  sessions: {
    orderBy: { occurredAt: "desc" },
    take: 1,
    select: { occurredAt: true },
  },
} satisfies Prisma.GameEntryInclude;

type EntryWithGame = Prisma.GameEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

/** The shared list filters, plus the platforms played on. */
export interface GameListFilters extends ListEntriesFilters {
  platforms?: string[];
}

const GAME_STATUS_SORT_ORDER = [
  "BACKLOG",
  "PLAYING",
  "COMPLETED",
  "DROPPED",
] as const;

/** What ranking a game entry reads — a light slice of its DTO. */
type GameRow = Pick<
  GameEntryResponseDto,
  | "id"
  | "status"
  | "rating"
  | "playtimeMinutes"
  | "startedAt"
  | "finishedAt"
  | "createdAt"
> & {
  game: Pick<GameItemResponseDto, "title"> & { releaseDate: string | null };
};

const GAME_ROW_SELECT = {
  id: true,
  gameItemId: true,
  status: true,
  playtimeMinutes: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
  gameItem: { select: { title: true, releaseDate: true } },
} satisfies Prisma.GameEntrySelect;

// The sorts on a stored column, which Postgres pages itself. Unset dates go
// last in the natural (newest first) order, where `timeMs` ranks them.
const GAME_SQL_SORTS: Partial<
  Record<
    GameSortKey,
    (asc: boolean) => Prisma.GameEntryOrderByWithRelationInput[]
  >
> = {
  added: (asc) => [{ createdAt: asc ? "asc" : "desc" }],
  playtime: (asc) => [{ playtimeMinutes: asc ? "asc" : "desc" }],
  finished: (asc) => [
    {
      finishedAt: { sort: asc ? "asc" : "desc", nulls: asc ? "first" : "last" },
    },
  ],
  started: (asc) => [
    {
      startedAt: { sort: asc ? "asc" : "desc", nulls: asc ? "first" : "last" },
    },
  ],
  released: (asc) => [
    {
      gameItem: {
        releaseDate: {
          sort: asc ? "asc" : "desc",
          nulls: asc ? "first" : "last",
        },
      },
    },
  ],
};

// Base comparator per criterion (its natural order); `order: "asc"` negates it.
function compareGameEntries(
  sort: GameSortKey,
  a: GameRow,
  b: GameRow,
  locale: string | undefined,
): number {
  switch (sort) {
    case "title":
      return compareTitles(a.game.title, b.game.title, locale);
    case "rating":
      return (b.rating ?? -1) - (a.rating ?? -1);
    case "playtime":
      return b.playtimeMinutes - a.playtimeMinutes;
    case "finished":
      return timeMs(b.finishedAt) - timeMs(a.finishedAt);
    case "started":
      return timeMs(b.startedAt) - timeMs(a.startedAt);
    case "released":
      return compareReleases(a.game.releaseDate, b.game.releaseDate);
    case "status":
      return (
        GAME_STATUS_SORT_ORDER.indexOf(a.status) -
        GAME_STATUS_SORT_ORDER.indexOf(b.status)
      );
    case "added":
      return b.createdAt.localeCompare(a.createdAt);
  }
}

@Injectable()
export class GameLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gameItemService: GameItemService,
    private readonly ageGate: AgeGateService,
    private readonly reviews: ReviewService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListService,
    private readonly sagas: GameSagaService,
  ) {}

  /**
   * Publishes a playthrough reaching COMPLETED, or leaving it, with the
   * game's length (IGDB's average time to beat, which gamification pays a
   * finish by). Resolves whether it was a finish.
   */
  private async publishCycleCompletion(
    userId: string,
    gameItemId: string,
    previousStatus: string | null | undefined,
    nextStatus: string,
    playthrough: { id: string; number: number },
  ): Promise<boolean> {
    const wasDone = previousStatus === GameStatus.COMPLETED;
    const isDone = nextStatus === GameStatus.COMPLETED;
    if (wasDone === isDone) return false;

    const item = await this.prisma.gameItem.findUnique({
      where: { id: gameItemId },
      select: { timeToBeatNormallyMin: true },
    });
    await this.eventBus.emitAsync(
      CycleCompletionChangedEvent.NAME,
      new CycleCompletionChangedEvent(
        userId,
        Domain.GAMES,
        playthrough,
        isDone,
        item?.timeToBeatNormallyMin ?? null,
      ),
    );
    return isDone;
  }

  /**
   * Publishes the game's series once every released game in it is finished
   * and nothing is announced. Checked on each finish.
   */
  private async publishSagaIfCompleted(
    userId: string,
    gameItemId: string,
  ): Promise<void> {
    const item = await this.prisma.gameItem.findUnique({
      where: { id: gameItemId },
      select: { sagaKey: true },
    });
    if (!item?.sagaKey) return;
    const saga = await this.sagas.completed(userId, item.sagaKey);
    if (!saga) return;

    await this.eventBus.emitAsync(
      SagaCompletedEvent.NAME,
      new SagaCompletedEvent(
        userId,
        Domain.GAMES,
        { key: item.sagaKey, title: saga.title },
        saga.works,
      ),
    );
  }

  /** Tells social what a write did to the entry's status and favourite. */
  private async publishStatusChange(
    userId: string,
    gameItemId: string,
    before: { status: string; favorite: boolean } | null,
    after: { status: string; favorite: boolean },
  ): Promise<void> {
    await this.eventBus.emitAsync(
      EntryStatusChangedEvent.NAME,
      new EntryStatusChangedEvent(
        {
          userId,
          domain: Domain.GAMES,
          targetType: WorkTargetType.GAME,
          targetId: gameItemId,
        },
        {
          prevStatus: before?.status ?? null,
          nextStatus: after.status,
          prevFavorite: before?.favorite ?? false,
          nextFavorite: after.favorite,
        },
      ),
    );
  }

  /** First touch of a game persists it (on-demand cache), then upserts the entry. */
  async upsertEntry(
    userId: string,
    dto: UpsertGameEntryDto,
  ): Promise<GameEntryResponseDto> {
    const gameItem = await this.gameItemService.upsertFromSource(
      dto.source,
      dto.sourceId,
    );

    // The detail page checks the catalogue's own flag, and so must
    // tracking the work straight from a search or an import.
    if (gameItem.isAdult) {
      const allowAdult = await this.ageGate.allowsAdultContent(userId);
      this.ageGate.assertAdultAllowed(true, allowAdult);
    }

    if (
      (dto.status !== undefined && dto.status !== GameStatus.BACKLOG) ||
      (dto.rating !== null && dto.rating !== undefined)
    ) {
      await assertGameReleased(this.prisma, gameItem.id);
    }

    const before = await this.prisma.gameEntry.findUnique({
      where: { userId_gameItemId: { userId, gameItemId: gameItem.id } },
      select: { status: true, favorite: true, finishedAt: true },
    });

    const changes = {
      status: dto.status,
      notes: dto.notes,
      favorite: dto.favorite,
      ...(dto.status === GameStatus.COMPLETED && !before?.finishedAt
        ? { finishedAt: new Date() }
        : {}),
    };
    let entry = await retryAfterUniqueRace(() =>
      this.prisma.gameEntry.upsert({
        where: { userId_gameItemId: { userId, gameItemId: gameItem.id } },
        update: changes,
        create: { userId, gameItemId: gameItem.id, ...changes },
        include: ENTRY_INCLUDE,
      }),
    );
    const statusPlaythrough =
      dto.status &&
      before?.status !== dto.status &&
      (before !== null || dto.status !== GameStatus.BACKLOG)
        ? await this.syncPlaythroughStatus(entry.id, dto.status)
        : null;

    if (statusPlaythrough) {
      entry = await this.prisma.gameEntry.findUniqueOrThrow({
        where: { id: entry.id },
        include: ENTRY_INCLUDE,
      });
    }

    await this.publishStatusChange(userId, gameItem.id, before, entry);

    if (before === null) {
      const count = await this.prisma.gameEntry.count({ where: { userId } });
      await this.eventBus.emitAsync(
        EntryAddedEvent.NAME,
        new EntryAddedEvent(userId, Domain.GAMES, entry.id, count === 1),
      );
    }

    if (
      statusPlaythrough &&
      (await this.publishCycleCompletion(
        userId,
        entry.gameItemId,
        before?.status,
        entry.status,
        statusPlaythrough,
      ))
    ) {
      await this.publishSagaIfCompleted(userId, entry.gameItemId);
    }

    if (dto.rating !== undefined) {
      await this.reviews.setRating(
        userId,
        WorkTargetType.GAME,
        gameItem.id,
        dto.rating,
      );
    }

    // add_title/mark_complete are two of the onboarding checklist's steps
    // (see OnboardingService) — pushed unconditionally rather than checking
    // whether onboarding is even still in progress first, since that check
    // would cost as much as the emit is worth avoiding.
    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.reviews.getRating(userId, WorkTargetType.GAME, gameItem.id),
    );
  }

  async listEntries(
    userId: string,
    filters: GameListFilters,
  ): Promise<PagedResult<GameEntryResponseDto>> {
    const where = this.entryWhere(userId, filters);
    const ratingsOf = (gameItemIds: string[]) =>
      this.reviews.getRatings(userId, WorkTargetType.GAME, gameItemIds);

    return listEntryPage(filters, {
      sortKeys: GAME_SORT_KEYS,
      defaultSort: "added",
      compare: compareGameEntries,
      sqlSorts: GAME_SQL_SORTS,
      sqlPage: async (orderBy, skip, take) => {
        const [page, total] = await Promise.all([
          this.prisma.gameEntry.findMany({
            where,
            orderBy: [...orderBy, ...RECENTLY_UPDATED_FIRST],
            skip,
            take,
            select: { id: true },
          }),
          this.prisma.gameEntry.count({ where }),
        ]);
        return { ids: page.map((e) => e.id), total };
      },
      rows: async (sort) => {
        const rows = await this.prisma.gameEntry.findMany({
          where,
          orderBy: RECENTLY_UPDATED_FIRST,
          select: GAME_ROW_SELECT,
        });
        const ratings =
          sort === "rating"
            ? await ratingsOf(rows.map((r) => r.gameItemId))
            : new Map<string, number>();
        return rows.map((r) => ({
          id: r.id,
          status: r.status,
          rating: ratings.get(r.gameItemId) ?? null,
          playtimeMinutes: r.playtimeMinutes,
          startedAt: r.startedAt?.toISOString() ?? null,
          finishedAt: r.finishedAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
          game: {
            title: r.gameItem.title,
            releaseDate: r.gameItem.releaseDate?.toISOString() ?? null,
          },
        }));
      },
      load: async (ids) => {
        const entries = await this.prisma.gameEntry.findMany({
          where: { id: { in: ids } },
          include: ENTRY_INCLUDE,
        });
        const ratings = await ratingsOf(entries.map((e) => e.gameItemId));
        return entries.map((e) =>
          toEntryDto(e, ratings.get(e.gameItemId) ?? null),
        );
      },
    });
  }

  /**
   * What's left to play among the entries the list would show under the same
   * filters (UX-02), from IGDB's "normal" playthrough average. A game IGDB
   * has no average for is left out of the total, and `counted` says so.
   */
  async getPile(
    userId: string,
    filters: GameListFilters,
  ): Promise<PileSummaryResponseDto> {
    const entries = await this.prisma.gameEntry.findMany({
      where: {
        AND: [
          this.entryWhere(userId, filters),
          { status: { in: [...GAME_PILE_STATUSES] } },
        ],
      },
      select: {
        status: true,
        playtimeMinutes: true,
        gameItem: { select: { timeToBeatNormallyMin: true } },
      },
    });
    return summarizePile(
      "MINUTES",
      entries.map((e) =>
        gamePileItem(
          e.status,
          e.gameItem.timeToBeatNormallyMin,
          e.playtimeMinutes,
        ),
      ),
    );
  }

  /**
   * How many entries each status pill stands for under the list's other
   * filters. A paused one counts as in progress too, as it filters.
   */
  async countStatuses(
    userId: string,
    filters: GameListFilters,
  ): Promise<EntryStatusCountResponseDto[]> {
    const where = this.entryWhere(userId, { ...filters, statuses: [] });
    const [byStatus, paused] = await Promise.all([
      this.prisma.gameEntry.groupBy({ by: ["status"], where, _count: true }),
      this.prisma.gameEntry.count({
        where: {
          AND: [where, pausedStatusClause(GameStatus.PLAYING, new Date())],
        },
      }),
    ]);
    return [
      ...byStatus.map((row) => ({ status: row.status, count: row._count })),
      { status: SESSION_FILTER_PAUSED, count: paused },
    ];
  }

  /**
   * Applies one change to every targeted entry, each through updateEntry
   * (or the list's addItem), so the side effects match a single update's.
   */
  async bulkUpdate(
    userId: string,
    dto: BulkUpdateGameEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkUpdate(dto);
    const batchQuery = filterBatchQuery(dto);
    const rows = await this.prisma.gameEntry.findMany({
      where: this.bulkWhere(userId, dto),
      orderBy: batchQuery?.orderBy ?? RECENTLY_UPDATED_FIRST,
      take: batchQuery?.take,
      select: {
        id: true,
        gameItemId: true,
        status: true,
        favorite: true,
        ownershipStatus: true,
        ownershipSource: true,
        gameItem: {
          select: { releaseDate: true, releaseDatePrecision: true },
        },
      },
    });
    const { batch: entries, next } = splitBatch(rows, dto);
    // An unreleased game in the selection is passed over, not the whole
    // batch failed on it.
    const waitsForRelease =
      (dto.status !== undefined && dto.status !== GameStatus.BACKLOG) ||
      (dto.ownershipStatus !== undefined &&
        dto.ownershipStatus !== GameOwnershipStatus.NONE);
    const held = waitsForRelease
      ? entries.filter((e) => isGameItemUpcoming(e.gameItem))
      : [];
    const result = await applyBulkUpdate(
      entries
        .filter((e) => !held.includes(e))
        .map((e) => ({ ...e, itemId: e.gameItemId })),
      dto,
      {
        update: (id, patch) =>
          this.updateEntry(userId, id, patch as UpdateGameEntryDto),
        addToList: (itemId, listId) =>
          addToList(this.lists, userId, listId, "GAME", itemId),
      },
    );
    return { ...result, skipped: result.skipped + held.length, next };
  }

  /** Removes every targeted entry, each through deleteEntry. */
  async bulkDelete(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkTarget(target);
    const rows = await this.prisma.gameEntry.findMany({
      where: this.bulkWhere(userId, target),
      ...filterBatchQuery(target),
      select: { id: true },
    });
    const { batch, next } = splitBatch(rows, target);
    const result = await applyToEntries(batch, async (e) => {
      await this.deleteEntry(userId, e.id);
      return true;
    });
    return { ...result, next };
  }

  private bulkWhere(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Prisma.GameEntryWhereInput {
    return target.filters
      ? { AND: [this.entryWhere(userId, target.filters), afterCursor(target)] }
      : { userId, id: { in: target.ids ?? [] } };
  }

  private entryWhere(
    userId: string,
    filters: GameListFilters,
  ): Prisma.GameEntryWhereInput {
    const q = searchTerm(filters);
    const statuses = filters.statuses ?? [];
    const persistedStatuses = statuses.filter(
      (status) => status !== SESSION_FILTER_PAUSED,
    ) as DbGameStatus[];
    const statusFilters: Prisma.GameEntryWhereInput[] = [];

    if (persistedStatuses.length > 0) {
      statusFilters.push({ status: { in: persistedStatuses } });
    }

    if (statuses.includes(SESSION_FILTER_PAUSED)) {
      statusFilters.push(pausedStatusClause(GameStatus.PLAYING, new Date()));
    }

    return {
      userId,
      AND: statusFilters.length > 0 ? [{ OR: statusFilters }] : undefined,
      favorite: filters.favorite ? true : undefined,
      ...loanWhere(filters.loan),
      platform: filters.platforms?.length
        ? { in: filters.platforms }
        : undefined,
      gameItem: q ? { title: titleContains(q) } : undefined,
    };
  }

  /** The platforms the user plays on, for the library's platform filter. */
  async listPlatforms(userId: string): Promise<string[]> {
    const rows = await this.prisma.gameEntry.findMany({
      where: { userId, platform: { not: null } },
      distinct: ["platform"],
      select: { platform: true },
    });
    return rows
      .flatMap((r) => (r.platform ? [r.platform] : []))
      .sort((a, b) => a.localeCompare(b));
  }

  /** IGDB's own platform names: one the game isn't on is refused. */
  private async assertPlatformOf(
    gameItemId: string,
    platform: string,
  ): Promise<void> {
    const game = await this.prisma.gameItem.findUniqueOrThrow({
      where: { id: gameItemId },
      select: { platforms: true },
    });
    if (!game.platforms.includes(platform))
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.LibraryGamePlatformInvalid,
      );
  }

  async getEntry(
    userId: string,
    entryId: string,
  ): Promise<GameEntryResponseDto> {
    const entry = await assertEntryOwnership(userId, () =>
      this.prisma.gameEntry.findUnique({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      }),
    );
    return toEntryDto(
      entry,
      await this.reviews.getRating(
        userId,
        WorkTargetType.GAME,
        entry.gameItemId,
      ),
    );
  }

  async updateEntry(
    userId: string,
    entryId: string,
    dto: UpdateGameEntryDto,
  ): Promise<GameEntryResponseDto> {
    const owned = await this.assertEntryOwnership(userId, entryId);

    if (
      (dto.status !== undefined && dto.status !== GameStatus.BACKLOG) ||
      (dto.rating !== null && dto.rating !== undefined) ||
      !!dto.playtimeMinutes ||
      !!dto.startedAt ||
      !!dto.finishedAt ||
      (dto.ownershipStatus !== undefined &&
        dto.ownershipStatus !== GameOwnershipStatus.NONE) ||
      !!dto.ownershipSource
    ) {
      await assertGameReleased(this.prisma, owned.gameItemId);
    }

    const platform = dto.platform?.trim() || null;
    if (platform) await this.assertPlatformOf(owned.gameItemId, platform);

    const before = owned;

    const typedFinish = typedFinishOf(dto.finishedAt, before.finishedAt);
    const completedPlaythrough =
      dto.status && before?.status !== dto.status
        ? await this.syncPlaythroughStatus(entryId, dto.status, typedFinish)
        : null;

    const entry = await this.prisma.gameEntry.update({
      where: { id: entryId },
      data: {
        status: dto.status,
        notes: dto.notes,
        favorite: dto.favorite,
        playtimeMinutes: dto.playtimeMinutes,
        startedAt:
          dto.startedAt === undefined ? undefined : toDateOrNull(dto.startedAt),
        finishedAt:
          dto.finishedAt === undefined
            ? dto.status === GameStatus.COMPLETED && before?.finishedAt === null
              ? new Date()
              : undefined
            : toDateOrNull(dto.finishedAt),
        ownershipStatus: dto.ownershipStatus,
        ownershipSource: ownershipSourceUpdate(owned.ownershipStatus, dto),
        ...loanUpdate(owned, dto),
        platform: dto.platform === undefined ? undefined : platform,
        releaseReminderAt:
          dto.releaseAlertsEnabled === undefined
            ? undefined
            : dto.releaseAlertsEnabled
              ? (owned.releaseReminderAt ?? new Date())
              : null,
      },
      include: ENTRY_INCLUDE,
    });

    // The finish of a game already completed, corrected: its playthrough
    // follows.
    if (
      typedFinish &&
      !completedPlaythrough &&
      entry.status === GameStatus.COMPLETED
    ) {
      await this.moveLatestFinish(entryId, typedFinish);
    }

    await this.publishStatusChange(userId, entry.gameItemId, before, entry);

    if (
      completedPlaythrough &&
      (await this.publishCycleCompletion(
        userId,
        entry.gameItemId,
        before?.status,
        entry.status,
        completedPlaythrough,
      ))
    ) {
      await this.publishSagaIfCompleted(userId, entry.gameItemId);
    }

    if (dto.rating !== undefined) {
      await this.reviews.setRating(
        userId,
        WorkTargetType.GAME,
        entry.gameItemId,
        dto.rating,
      );
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.reviews.getRating(
        userId,
        WorkTargetType.GAME,
        entry.gameItemId,
      ),
    );
  }

  /** Reviews and comments target the work, not the entry: cleaned up here. */
  async deleteEntry(userId: string, entryId: string): Promise<void> {
    const entry = await this.assertEntryOwnership(userId, entryId);

    // Loaded before the transaction because cycles cascade with the entry.
    const playthroughs = await this.prisma.gamePlaythrough.findMany({
      where: { gameEntryId: entryId },
      select: { id: true },
    });
    const sessions = await this.prisma.gameSession.findMany({
      where: { gameEntryId: entryId },
      select: { id: true, createdAt: true },
    });
    // Same reason: the transaction below deletes this Review outright (not
    // via ReviewService, which handles its own XP revocation) —
    // WORK_RATED/REVIEW_WRITTEN/REVIEW_DETAILED would otherwise linger
    // until the next nightly reconciliation.
    const reviews = await this.prisma.review.findMany({
      where: { userId, targetId: entry.gameItemId },
      select: { id: true },
    });

    await this.prisma.$transaction([
      ...polymorphicTargetCleanup(
        this.prisma,
        userId,
        [WorkTargetType.GAME],
        [entry.gameItemId],
      ),
      this.prisma.gameEntry.delete({ where: { id: entryId } }),
    ]);

    await this.eventBus.emitAsync(
      EntryRemovedEvent.NAME,
      new EntryRemovedEvent(userId, Domain.GAMES, entryId, [
        {
          model: "GamePlaythrough",
          ids: playthroughs.map((playthrough) => playthrough.id),
        },
        { model: "Review", ids: reviews.map((r) => r.id) },
      ]),
    );

    for (const session of sessions) {
      await this.eventBus.emitAsync(
        SessionRemovedEvent.NAME,
        new SessionRemovedEvent(
          userId,
          { model: "GameSession", id: session.id },
          session.createdAt,
        ),
      );
    }
  }

  /**
   * Game detail page: catalogue metadata + the user's library state in one
   * call. Served from the cache when the game is already persisted, otherwise
   * fetched live (persisting nothing — a previewed game must not enter the
   * on-demand cache).
   */
  async getGameDetail(
    userId: string,
    source: GameSource,
    sourceId: string,
  ): Promise<GameDetailResponseDto> {
    const details = await this.gameItemService.getLiveDetails(source, sourceId);
    const allowAdult = await this.ageGate.allowsAdultContent(userId);
    this.ageGate.assertAdultAllowed(details.isAdult, allowAdult);

    details.similarGames = filterAdultContent(details.similarGames, allowAdult);
    details.franchises = details.franchises.map((franchise) => ({
      ...franchise,
      games: filterAdultContent(franchise.games, allowAdult),
    }));
    details.otherVersions = filterAdultContent(
      details.otherVersions,
      allowAdult,
    );

    const ref = await this.prisma.gameExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
    });

    return {
      ...details,
      commentTargetId: ref?.gameItemId ?? null,
      entry: ref ? await this.entryFor(userId, ref.gameItemId) : null,
    };
  }

  /**
   * The page's first paint for a game the instance already stores, without
   * calling IGDB (see BookLibraryService.getStoredBookDetail). Null when
   * nobody tracks it, or for an 18+ title the account can't see.
   */
  async getStoredGameDetail(
    userId: string,
    source: GameSource,
    sourceId: string,
  ): Promise<GameDetailResponseDto | null> {
    const ref = await this.prisma.gameExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: { gameItem: true },
    });
    if (!ref) return null;

    const item = ref.gameItem;

    if (item.isAdult && !(await this.ageGate.allowsAdultContent(userId))) {
      return null;
    }

    const hasTimeToBeat =
      item.timeToBeatHastilyMin !== null ||
      item.timeToBeatNormallyMin !== null ||
      item.timeToBeatCompletelyMin !== null;

    return {
      source,
      sourceId,
      title: item.title,
      year: item.releaseDate?.getUTCFullYear() ?? null,
      coverUrl: item.coverUrl,
      isAdult: item.isAdult,
      overview: item.overview,
      backdropUrl: item.backdropUrl,
      screenshots: [],
      genres: item.genres,
      platforms: item.platforms,
      releaseDate: item.releaseDate ? utcDateKey(item.releaseDate) : null,
      releaseDatePrecision: item.releaseDatePrecision,
      upcoming: isGameItemUpcoming(item),
      website: null,
      stores: [],
      languages: [],
      similarGames: [],
      developers: [],
      publishers: [],
      developerRefs: [],
      publisherRefs: [],
      gameModes: [],
      playerPerspectives: [],
      addons: [],
      otherVersions: [],
      franchises: [],
      ratings: [],
      storyline: null,
      trailerVideoId: null,
      ageRatingImageUrls: [],
      multiplayerModes: [],
      timeToBeat: hasTimeToBeat
        ? {
            hastilyMin: item.timeToBeatHastilyMin,
            normallyMin: item.timeToBeatNormallyMin,
            completelyMin: item.timeToBeatCompletelyMin,
            submissions: item.timeToBeatSubmissions ?? 0,
          }
        : null,
      commentTargetId: item.id,
      entry: await this.entryFor(userId, item.id),
    };
  }

  private async entryFor(
    userId: string,
    gameItemId: string,
  ): Promise<GameEntryResponseDto | null> {
    const entryRow = await this.prisma.gameEntry.findUnique({
      where: { userId_gameItemId: { userId, gameItemId } },
      include: ENTRY_INCLUDE,
    });
    if (!entryRow) return null;

    return toEntryDto(
      entryRow,
      await this.reviews.getRating(userId, WorkTargetType.GAME, gameItemId),
    );
  }

  private assertEntryOwnership(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.gameEntry.findUnique({
        where: { id: entryId },
        include: LOAN_INCLUDE,
      }),
    );
  }

  private async moveLatestFinish(entryId: string, finishedAt: Date) {
    const latest = await this.prisma.gamePlaythrough.findFirst({
      where: { gameEntryId: entryId, status: TrackingCycleStatus.COMPLETED },
      orderBy: { number: "desc" },
      select: { id: true },
    });

    if (latest) {
      await this.prisma.gamePlaythrough.update({
        where: { id: latest.id },
        data: { finishedAt },
      });
    }
  }

  /** `finishedAt`: the finish the player typed, for a game logged after the fact. */
  private async syncPlaythroughStatus(
    entryId: string,
    status: DbGameStatus,
    finishedAt?: Date,
  ) {
    const active = await this.prisma.gamePlaythrough.findFirst({
      where: { gameEntryId: entryId, status: TrackingCycleStatus.ACTIVE },
      include: { _count: { select: { sessions: true } } },
    });
    const latest =
      active ??
      (await this.prisma.gamePlaythrough.findFirst({
        where: { gameEntryId: entryId },
        orderBy: { number: "desc" },
        include: { _count: { select: { sessions: true } } },
      }));

    if (status === GameStatus.BACKLOG) {
      if (active && active._count.sessions === 0) {
        await this.prisma.gamePlaythrough.delete({ where: { id: active.id } });
      }

      return null;
    }

    if (status === GameStatus.PLAYING) {
      if (active) return active;

      if (latest) {
        return this.prisma.gamePlaythrough.update({
          where: { id: latest.id },
          data: { status: TrackingCycleStatus.ACTIVE, finishedAt: null },
        });
      }

      return this.prisma.gamePlaythrough.create({
        data: {
          gameEntryId: entryId,
          number: 1,
          status: TrackingCycleStatus.ACTIVE,
          startedAt: new Date(),
        },
      });
    }

    const target =
      active ??
      latest ??
      (await this.prisma.gamePlaythrough.create({
        data: {
          gameEntryId: entryId,
          number: 1,
          status: TrackingCycleStatus.ACTIVE,
          startedAt: new Date(),
        },
      }));
    return this.prisma.gamePlaythrough.update({
      where: { id: target.id },
      data: {
        status:
          status === GameStatus.COMPLETED
            ? TrackingCycleStatus.COMPLETED
            : TrackingCycleStatus.DROPPED,
        finishedAt: finishedAt ?? new Date(),
      },
    });
  }
}

function toEntryDto(
  entry: EntryWithGame,
  rating: number | null,
): GameEntryResponseDto {
  return {
    id: entry.id,
    game: toGameItemDto(entry.gameItem),
    status: entry.status,
    rating,
    notes: entry.notes,
    favorite: entry.favorite,
    playtimeMinutes: entry.playtimeMinutes,
    trackedPlaytimeMinutes: entry.trackedPlaytimeMinutes,
    steamPlaytimeMinutes: entry.steamPlaytimeMinutes,
    steamSyncedAt: entry.steamSyncedAt?.toISOString() ?? null,
    lastSessionAt: entry.sessions[0]?.occurredAt.toISOString() ?? null,
    startedAt: entry.startedAt?.toISOString() ?? null,
    finishedAt: entry.finishedAt?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
    playthroughs: entry.playthroughs.map(toPlaythroughDto),
    ownershipStatus: entry.ownershipStatus as GameOwnershipStatus,
    ownershipSource: entry.ownershipSource,
    ...loanFields(entry),
    loanActive: isLoanActive(entry),
    platform: entry.platform,
    releaseAlertsEnabled: entry.releaseReminderAt !== null,
  };
}
