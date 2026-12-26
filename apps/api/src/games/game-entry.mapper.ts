import { GameOwnershipStatus } from "@loomkeep/shared/enums";
import type { Prisma } from "@prisma/client";
import {
  isLoanActive,
  LOAN_INCLUDE,
  loanFields,
} from "../work/entry-loan.util";
import type { GameEntryResponseDto } from "./dto/game-entry-response.dto";
import { toGameItemDto } from "./game-item.mapper";
import { toPlaythroughDto } from "./game-playthrough.mapper";

export const ENTRY_INCLUDE = {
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

export type EntryWithGame = Prisma.GameEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

export function toEntryDto(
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
    usualPlaytimeMinutes: entry.gameItem.timeToBeatNormallyMin,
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
