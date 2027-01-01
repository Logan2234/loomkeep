import {
  Domain,
  GameStatus,
  SessionCycleAction,
  TrackingCycleStatus,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { estimateCompletionDate, resumesPaused } from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import {
  SessionSource,
  type GamePlaythrough,
  type GameSession,
  type Prisma,
} from "@prisma/client";
import { toPagedResult } from "../common/pagination.util";
import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { sessionPeriodMinutes } from "../common/session-period.util";
import {
  normalizeSessionNotes,
  SESSION_PAGE_SIZE,
  sessionDate,
} from "../common/session.util";
import { GAME_STATUS_BY_CYCLE } from "../common/tracking-cycle-status.util";
import { PrismaService } from "../prisma/prisma.service";
import {
  assertEntryOwnership,
  assertSessionOwnership,
} from "../work/entry-lifecycle.util";
import {
  SessionLoggedEvent,
  SessionRemovedEvent,
  SessionUpdatedEvent,
} from "../work/session.events";
import { CreateGameSessionDto } from "./dto/create-game-session.dto";
import type {
  GameSessionMutationResponseDto,
  GameSessionResponseDto,
  GameSessionSummaryResponseDto,
} from "./dto/game-session-response.dto";
import { UpdateGameSessionDto } from "./dto/update-game-session.dto";
import { toPlaythroughDto } from "./game-playthrough.mapper";
import { assertGameReleased } from "./game-release.util";

@Injectable()
export class GameSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
  ) {}

  async list(
    userId: string,
    entryId: string,
    page = 1,
  ): Promise<GameSessionSummaryResponseDto> {
    const entry = await this.ownedEntry(userId, entryId);
    return this.summary(entry, Math.max(1, page));
  }

  async create(
    userId: string,
    entryId: string,
    dto: CreateGameSessionDto,
    source: SessionSource = SessionSource.MANUAL,
  ): Promise<GameSessionMutationResponseDto> {
    const occurredAt = sessionDate(dto.occurredAt);
    const entry = await this.ownedEntry(userId, entryId);

    // An import reports play that happened, whatever IGDB says of the release.
    if (source !== SessionSource.IMPORT) {
      await assertGameReleased(this.prisma, entry.gameItemId);
    }

    const { session, playthrough } = await retryAfterUniqueRace(() =>
      // Two first sessions at once may both create cycle number 1; the
      // retry then finds the one the other created.
      this.prisma.$transaction(async (tx) => {
        const playthrough = await this.resolvePlaythrough(
          tx,
          entry,
          occurredAt,
          dto.cycleAction,
        );
        const status = playthrough
          ? await this.statusOncePlayed(tx, entry, occurredAt)
          : undefined;
        const created = await tx.gameSession.create({
          data: {
            gameEntryId: entry.id,
            playthroughId: playthrough?.id ?? null,
            durationMinutes: dto.durationMinutes,
            notes: normalizeSessionNotes(dto.notes),
            occurredAt,
            source,
          },
        });

        if (playthrough) {
          await tx.gamePlaythrough.update({
            where: { id: playthrough.id },
            data: { trackedMinutes: { increment: dto.durationMinutes } },
          });
        }

        await tx.gameEntry.update({
          where: { id: entry.id },
          data: {
            trackedPlaytimeMinutes: { increment: dto.durationMinutes },
            ...(entry.steamPlaytimeMinutes === null
              ? { playtimeMinutes: { increment: dto.durationMinutes } }
              : {}),
            status,
            ...(playthrough && entry.startedAt === null
              ? { startedAt: occurredAt }
              : {}),
          },
        });
        return { session: created, playthrough };
      }),
    );

    await this.eventBus.emitAsync(
      SessionLoggedEvent.NAME,
      new SessionLoggedEvent(
        userId,
        Domain.GAMES,
        { model: "GameSession", id: session.id },
        { type: WorkTargetType.GAME, id: entry.gameItemId },
        this.activityData(session),
      ),
    );

    return {
      session: toDto(session, playthrough?.number ?? null),
      summary: await this.summary(
        {
          ...entry,
          trackedPlaytimeMinutes:
            entry.trackedPlaytimeMinutes + dto.durationMinutes,
        },
        1,
      ),
    };
  }

  async update(
    userId: string,
    sessionId: string,
    dto: UpdateGameSessionDto,
  ): Promise<GameSessionMutationResponseDto> {
    const before = await this.ownedSession(userId, sessionId);
    const occurredAt = dto.occurredAt
      ? sessionDate(dto.occurredAt)
      : before.occurredAt;
    const durationMinutes = dto.durationMinutes ?? before.durationMinutes;
    const notes =
      dto.notes === undefined ? before.notes : normalizeSessionNotes(dto.notes);
    const delta = durationMinutes - before.durationMinutes;
    const session = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.gameSession.update({
        where: { id: sessionId },
        data: { durationMinutes, notes, occurredAt },
      });

      if (delta !== 0) {
        if (before.playthroughId) {
          await tx.gamePlaythrough.update({
            where: { id: before.playthroughId },
            data: { trackedMinutes: { increment: delta } },
          });
        }

        await tx.gameEntry.update({
          where: { id: before.gameEntryId },
          data: {
            trackedPlaytimeMinutes: { increment: delta },
            ...(before.gameEntry.steamPlaytimeMinutes === null
              ? {
                  playtimeMinutes: await shiftedPlaytime(
                    tx,
                    before.gameEntryId,
                    delta,
                  ),
                }
              : {}),
          },
        });
      }

      return updated;
    });

    await this.eventBus.emitAsync(
      SessionUpdatedEvent.NAME,
      new SessionUpdatedEvent(
        { model: "GameSession", id: session.id },
        this.activityData(session),
      ),
    );
    const entry = await this.ownedEntry(userId, before.gameEntryId);
    return {
      session: toDto(session, before.playthrough?.number ?? null),
      summary: await this.summary(entry, 1),
    };
  }

  async delete(userId: string, sessionId: string): Promise<void> {
    const session = await this.ownedSession(userId, sessionId);
    await this.prisma.$transaction(async (tx) => {
      await tx.gameSession.delete({ where: { id: sessionId } });
      let lifecycleData: Prisma.GameEntryUpdateInput = {};

      if (session.playthroughId) {
        const remainingInPlaythrough = await tx.gameSession.count({
          where: { playthroughId: session.playthroughId },
        });

        // Ongoing and paused were chosen: a session less doesn't undo them.
        const chosen =
          session.gameEntry.status === GameStatus.ONGOING ||
          session.gameEntry.status === GameStatus.PAUSED;

        if (
          remainingInPlaythrough === 0 &&
          session.playthrough?.status === TrackingCycleStatus.ACTIVE &&
          !chosen
        ) {
          await tx.gamePlaythrough.delete({
            where: { id: session.playthroughId },
          });
          const previous = await tx.gamePlaythrough.findFirst({
            where: { gameEntryId: session.gameEntryId },
            orderBy: { number: "desc" },
          });
          lifecycleData = previous
            ? {
                status: GAME_STATUS_BY_CYCLE[previous.status],
              }
            : { status: "BACKLOG", startedAt: null };
        } else {
          await tx.gamePlaythrough.update({
            where: { id: session.playthroughId },
            data: { trackedMinutes: { decrement: session.durationMinutes } },
          });
        }
      }

      await tx.gameEntry.update({
        where: { id: session.gameEntryId },
        data: {
          trackedPlaytimeMinutes: { decrement: session.durationMinutes },
          ...(session.gameEntry.steamPlaytimeMinutes === null
            ? {
                playtimeMinutes: await shiftedPlaytime(
                  tx,
                  session.gameEntryId,
                  -session.durationMinutes,
                ),
              }
            : {}),
          ...lifecycleData,
        },
      });
    });
    await this.eventBus.emitAsync(
      SessionRemovedEvent.NAME,
      new SessionRemovedEvent(
        userId,
        { model: "GameSession", id: sessionId },
        session.createdAt,
      ),
    );
  }

  private async summary(
    entry: { id: string; trackedPlaytimeMinutes: number },
    page: number,
  ): Promise<GameSessionSummaryResponseDto> {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 40);
    const [rows, user, totalSessions, recent] = await Promise.all([
      this.prisma.gameSession.findMany({
        where: { gameEntryId: entry.id },
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * SESSION_PAGE_SIZE,
        take: SESSION_PAGE_SIZE + 1,
        include: { playthrough: { select: { number: true } } },
      }),
      this.prisma.gameEntry.findUniqueOrThrow({
        where: { id: entry.id },
        select: {
          user: { select: { timezone: true } },
          status: true,
          gameItem: { select: { timeToBeatNormallyMin: true } },
          playthroughs: {
            where: { status: TrackingCycleStatus.ACTIVE },
            take: 1,
            select: {
              id: true,
              number: true,
              status: true,
              startedAt: true,
              finishedAt: true,
              trackedMinutes: true,
              _count: { select: { sessions: true } },
            },
          },
        },
      }),
      this.prisma.gameSession.count({
        where: { gameEntryId: entry.id },
      }),
      this.prisma.gameSession.findMany({
        where: { gameEntryId: entry.id, occurredAt: { gte: since } },
        select: {
          occurredAt: true,
          durationMinutes: true,
          playthroughId: true,
        },
      }),
    ]);
    const periods = sessionPeriodMinutes(recent, user.user.timezone ?? "UTC");
    const active = user.playthroughs[0];
    const targetMinutes = user.gameItem.timeToBeatNormallyMin;
    const estimatedCompletionDate =
      user.status === "PLAYING" && active && targetMinutes
        ? estimateCompletionDate(
            targetMinutes - active.trackedMinutes,
            recent
              .filter((session) => session.playthroughId === active.id)
              .map((session) => ({
                occurredAt: session.occurredAt,
                minutes: session.durationMinutes,
              })),
            user.user.timezone ?? "UTC",
          )
        : null;
    const { items, hasMore } = toPagedResult(rows, SESSION_PAGE_SIZE);
    return {
      items: items.map((session) =>
        toDto(session, session.playthrough?.number ?? null),
      ),
      hasMore,
      totalSessions,
      totalTrackedMinutes: entry.trackedPlaytimeMinutes,
      estimatedCompletionDate,
      activePlaythrough: user.playthroughs[0]
        ? toPlaythroughDto(user.playthroughs[0])
        : null,
      ...periods,
    };
  }

  private ownedEntry(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.gameEntry.findUnique({
        where: { id: entryId },
        select: {
          id: true,
          userId: true,
          gameItemId: true,
          status: true,
          startedAt: true,
          playtimeMinutes: true,
          trackedPlaytimeMinutes: true,
          steamPlaytimeMinutes: true,
          finishedAt: true,
        },
      }),
    );
  }

  private ownedSession(userId: string, sessionId: string) {
    return assertSessionOwnership(
      userId,
      () =>
        this.prisma.gameSession.findUnique({
          where: { id: sessionId },
          include: {
            gameEntry: {
              select: {
                userId: true,
                status: true,
                steamPlaytimeMinutes: true,
              },
            },
            playthrough: {
              select: { number: true, status: true },
            },
          },
        }),
      (session) => session.gameEntry.userId,
    );
  }

  private async resolvePlaythrough(
    tx: Prisma.TransactionClient,
    entry: Awaited<ReturnType<GameSessionService["ownedEntry"]>>,
    occurredAt: Date,
    action?: (typeof SessionCycleAction)[keyof typeof SessionCycleAction],
  ): Promise<Pick<GamePlaythrough, "id" | "number"> | null> {
    if (action === SessionCycleAction.HISTORY_ONLY) return null;

    const active = await tx.gamePlaythrough.findFirst({
      where: {
        gameEntryId: entry.id,
        status: TrackingCycleStatus.ACTIVE,
      },
      orderBy: { number: "desc" },
    });
    if (active) return active;

    if (entry.status === "DROPPED" && action === SessionCycleAction.CONTINUE) {
      const dropped = await tx.gamePlaythrough.findFirst({
        where: {
          gameEntryId: entry.id,
          status: TrackingCycleStatus.DROPPED,
        },
        orderBy: { number: "desc" },
      });

      if (dropped) {
        return tx.gamePlaythrough.update({
          where: { id: dropped.id },
          data: { status: TrackingCycleStatus.ACTIVE, finishedAt: null },
        });
      }
    }

    const mayStart =
      entry.status === "BACKLOG" ||
      entry.status === "PLAYING" ||
      entry.status === "ONGOING" ||
      entry.status === "PAUSED" ||
      action === SessionCycleAction.RESTART;
    if (!mayStart) return null;

    const last = await tx.gamePlaythrough.aggregate({
      where: { gameEntryId: entry.id },
      _max: { number: true },
    });
    return tx.gamePlaythrough.create({
      data: {
        gameEntryId: entry.id,
        number: (last._max.number ?? 0) + 1,
        status: TrackingCycleStatus.ACTIVE,
        startedAt: occurredAt,
      },
    });
  }

  /** What a session makes of the game: played, unless it has no end. */
  private async statusOncePlayed(
    tx: Prisma.TransactionClient,
    entry: { id: string; status: GameStatus },
    occurredAt: Date,
  ): Promise<GameStatus> {
    if (entry.status === GameStatus.ONGOING) return GameStatus.ONGOING;
    if (entry.status !== GameStatus.PAUSED) return GameStatus.PLAYING;

    const last = await tx.gameSession.findFirst({
      where: { gameEntryId: entry.id },
      orderBy: { occurredAt: "desc" },
      select: { occurredAt: true },
    });
    return resumesPaused(occurredAt, last?.occurredAt ?? null)
      ? GameStatus.PLAYING
      : GameStatus.PAUSED;
  }

  private activityData(
    session: Pick<GameSession, "durationMinutes" | "occurredAt">,
  ) {
    return {
      durationMinutes: session.durationMinutes,
      occurredAt: session.occurredAt.toISOString(),
    };
  }
}

function toDto(
  session: GameSession,
  playthroughNumber: number | null = null,
): GameSessionResponseDto {
  return {
    id: session.id,
    playthroughId: session.playthroughId,
    playthroughNumber,
    durationMinutes: session.durationMinutes,
    notes: session.notes,
    occurredAt: session.occurredAt.toISOString(),
    source: session.source,
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
  };
}

/**
 * The entry's play time moved by `delta`, floored at 0. The total is
 * hand-editable, so it can be lower than the sessions it once counted, and
 * the database refuses a negative one (GameEntry_playtimeMinutes_check).
 */
async function shiftedPlaytime(
  tx: Prisma.TransactionClient,
  gameEntryId: string,
  delta: number,
): Promise<number> {
  const { playtimeMinutes } = await tx.gameEntry.findUniqueOrThrow({
    where: { id: gameEntryId },
    select: { playtimeMinutes: true },
  });
  return Math.max(0, playtimeMinutes + delta);
}
