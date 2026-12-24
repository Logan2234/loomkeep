import type { GameStatus } from "@loomkeep/shared/enums";
import {
  GameOwnershipStatus,
  TrackingCycleStatus,
} from "@loomkeep/shared/enums";
import type { PrismaService } from "../prisma/prisma.service";

/**
 * The write a Steam import makes to GameEntry, kept here beside the games
 * module that owns the table. No side effect runs: an import earns its XP
 * once, at the end (ImportJobService).
 */
export class GameEntryImportWriter {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * A game from the user's Steam library. A new entry is, by definition,
   * owned digitally on Steam. A reimport only refreshes Steam's own counter:
   * the user's Loomkeep status, notes, dates, ownership and sessions survive.
   */
  async syncSteamGame(
    userId: string,
    gameItemId: string,
    game: { status: GameStatus; playtimeMinutes: number; syncedAt: Date },
  ): Promise<void> {
    await this.prisma.gameEntry.upsert({
      where: { userId_gameItemId: { userId, gameItemId } },
      update: {
        playtimeMinutes: game.playtimeMinutes,
        steamPlaytimeMinutes: game.playtimeMinutes,
        steamSyncedAt: game.syncedAt,
      },
      create: {
        userId,
        gameItemId,
        status: game.status,
        playtimeMinutes: game.playtimeMinutes,
        steamPlaytimeMinutes: game.playtimeMinutes,
        steamSyncedAt: game.syncedAt,
        ownershipStatus: GameOwnershipStatus.DIGITAL,
        ownershipSource: "Steam",
        playthroughs: finishedPlaythrough(game),
      },
    });
  }

  /**
   * A game answered on the starter deck (UX-09) or a row of a CSV import:
   * its status, whether it is a favourite, and what the row adds. An entry
   * the user already has is left as it is.
   */
  async addGame(
    userId: string,
    gameItemId: string,
    game: {
      status: GameStatus;
      favorite: boolean;
      notes?: string | null;
      startedAt?: Date | null;
      finishedAt?: Date | null;
    },
  ): Promise<void> {
    await this.prisma.gameEntry.upsert({
      where: { userId_gameItemId: { userId, gameItemId } },
      update: {},
      create: {
        userId,
        gameItemId,
        ...game,
        playthroughs: finishedPlaythrough(game),
      },
    });
  }

  /** Drops the user's entry of one game; its playthroughs and sessions cascade. */
  async removeTitle(userId: string, gameItemId: string): Promise<void> {
    await this.prisma.gameEntry.deleteMany({ where: { userId, gameItemId } });
  }
}

/** A finished game's first playthrough: what the yearly and all-time figures count. */
function finishedPlaythrough(game: {
  status: GameStatus;
  startedAt?: Date | null;
  finishedAt?: Date | null;
}) {
  if (game.status !== "COMPLETED") return undefined;
  return {
    create: {
      number: 1,
      status: TrackingCycleStatus.COMPLETED,
      startedAt: game.startedAt ?? null,
      finishedAt: game.finishedAt ?? null,
    },
  };
}
