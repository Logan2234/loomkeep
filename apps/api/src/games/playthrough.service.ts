import {
  Domain,
  GameStatus,
  TrackingCycleStatus,
} from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { GameStatus as DbGameStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { publishCycleCompletionChange } from "../work/entry-publish.util";

/**
 * The playthroughs behind a game's entry: what the entry's status and finish
 * date say is written to them, and their end is announced for XP.
 */
@Injectable()
export class PlaythroughService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
  ) {}

  /**
   * Publishes a playthrough reaching COMPLETED, or leaving it; a game's
   * length is IGDB's average time to beat.
   */
  publishCycleCompletion(
    userId: string,
    gameItemId: string,
    previousStatus: string | null | undefined,
    nextStatus: string,
    playthrough: { id: string; number: number },
  ): Promise<boolean> {
    return publishCycleCompletionChange(
      this.eventBus,
      { userId, domain: Domain.GAMES, cycle: playthrough },
      previousStatus === GameStatus.COMPLETED,
      nextStatus === GameStatus.COMPLETED,
      async () => {
        const item = await this.prisma.gameItem.findUnique({
          where: { id: gameItemId },
          select: { timeToBeatNormallyMin: true },
        });
        return item?.timeToBeatNormallyMin ?? null;
      },
    );
  }

  async moveLatestFinish(entryId: string, finishedAt: Date) {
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
  async syncPlaythroughStatus(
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

    if (
      status === GameStatus.PLAYING ||
      status === GameStatus.ONGOING ||
      status === GameStatus.PAUSED
    ) {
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
