import { ErrorCode } from "@loomkeep/shared/catalog";
import { RealtimeEvent } from "@loomkeep/shared/contracts";
import {
  Domain,
  GameOwnershipStatus,
  GameStatus,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { canPause } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { toDateOrNull } from "../common/date.util";
import { EventsGateway } from "../events/events.gateway";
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
import {
  assertEntryOwnership,
  assertPausable,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
  typedFinishOf,
} from "../work/entry-lifecycle.util";
import { publishStatusChange } from "../work/entry-publish.util";
import {
  EntryAddedEvent,
  EntryRemovedEvent,
  SagaCompletedEvent,
} from "../work/entry.events";

import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { ListItemService } from "../lists/list-item.service";
import { PrismaService } from "../prisma/prisma.service";
import { AgeGateService } from "../users/age-gate.service";
import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import {
  LOAN_INCLUDE,
  loanUpdate,
  ownershipSourceUpdate,
} from "../work/entry-loan.util";
import { isItemUpcoming } from "../work/release-date.util";
import { SessionRemovedEvent } from "../work/session.events";
import type { BulkUpdateGameEntriesBody } from "./dto/bulk-update-game-entries.dto";
import type { GameEntryResponseDto } from "./dto/game-entry-response.dto";
import { UpdateGameEntryDto } from "./dto/update-game-entry.dto";
import { UpsertGameEntryDto } from "./dto/upsert-game-entry.dto";
import { gameEntryWhere } from "./game-browse.util";
import { ENTRY_INCLUDE, toEntryDto } from "./game-entry.mapper";
import { GameItemService } from "./game-item.service";
import { assertGameReleased } from "./game-release.util";
import { GameSagaService } from "./game-saga.service";
import { PlaythroughService } from "./playthrough.service";

@Injectable()
export class GameLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gameItemService: GameItemService,
    private readonly ageGate: AgeGateService,
    private readonly ratings: RatingService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListItemService,
    private readonly sagas: GameSagaService,
    private readonly playthroughs: PlaythroughService,
  ) {}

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

    assertPausable(before, dto.status);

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
        ? await this.playthroughs.syncPlaythroughStatus(entry.id, dto.status)
        : null;

    if (statusPlaythrough) {
      entry = await this.prisma.gameEntry.findUniqueOrThrow({
        where: { id: entry.id },
        include: ENTRY_INCLUDE,
      });
    }

    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.GAMES,
        targetType: WorkTargetType.GAME,
        targetId: gameItem.id,
      },
      before,
      entry,
    );

    if (before === null) {
      const count = await this.prisma.gameEntry.count({ where: { userId } });
      await this.eventBus.emitAsync(
        EntryAddedEvent.NAME,
        new EntryAddedEvent(userId, Domain.GAMES, entry.id, count === 1),
      );
    }

    if (
      statusPlaythrough &&
      (await this.playthroughs.publishCycleCompletion(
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
      await this.ratings.setRating(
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
      await this.ratings.getRating(userId, WorkTargetType.GAME, gameItem.id),
    );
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
      ? entries.filter((e) => isItemUpcoming(e.gameItem))
      : [];
    const result = await applyBulkUpdate(
      entries
        .filter((e) => !held.includes(e))
        .map((e) => ({ ...e, itemId: e.gameItemId })),
      dto,
      {
        update: (id, patch) =>
          this.updateEntry(userId, id, patch as UpdateGameEntryDto),
        setStatus: async (entry, status) => {
          if (
            status === GameStatus.PAUSED &&
            !canPause(entry.status as GameStatus)
          )
            return false;
          await this.updateEntry(userId, entry.id, {
            status: status as GameStatus,
          });
          return true;
        },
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
    return bulkDeleteEntries(
      target,
      (batch) =>
        this.prisma.gameEntry.findMany({
          where: this.bulkWhere(userId, target),
          ...batch,
          select: { id: true },
        }),
      (entryId) => this.deleteEntry(userId, entryId),
    );
  }

  private bulkWhere(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Prisma.GameEntryWhereInput {
    return bulkTargetWhere(userId, target, gameEntryWhere);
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

    assertPausable(before, dto.status);

    const typedFinish = typedFinishOf(dto.finishedAt, before.finishedAt);
    const completedPlaythrough =
      dto.status && before?.status !== dto.status
        ? await this.playthroughs.syncPlaythroughStatus(
            entryId,
            dto.status,
            typedFinish,
          )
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
      await this.playthroughs.moveLatestFinish(entryId, typedFinish);
    }

    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.GAMES,
        targetType: WorkTargetType.GAME,
        targetId: entry.gameItemId,
      },
      before,
      entry,
    );

    if (
      completedPlaythrough &&
      (await this.playthroughs.publishCycleCompletion(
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
      await this.ratings.setRating(
        userId,
        WorkTargetType.GAME,
        entry.gameItemId,
        dto.rating,
      );
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.ratings.getRating(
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

  private assertEntryOwnership(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.gameEntry.findUnique({
        where: { id: entryId },
        include: LOAN_INCLUDE,
      }),
    );
  }
}
