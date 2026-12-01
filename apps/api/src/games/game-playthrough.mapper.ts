import type { Prisma } from "@prisma/client";
import type { GamePlaythroughResponseDto } from "./dto/game-entry-response.dto";

export function toPlaythroughDto(
  playthrough: Prisma.GamePlaythroughGetPayload<{
    select: {
      id: true;
      number: true;
      status: true;
      startedAt: true;
      finishedAt: true;
      trackedMinutes: true;
      legacyIncomplete: true;
      _count: { select: { sessions: true } };
    };
  }>,
): GamePlaythroughResponseDto {
  return {
    id: playthrough.id,
    number: playthrough.number,
    status: playthrough.status,
    startedAt: playthrough.startedAt?.toISOString() ?? null,
    finishedAt: playthrough.finishedAt?.toISOString() ?? null,
    sessionCount: playthrough._count.sessions,
    trackedMinutes: playthrough.trackedMinutes,
    legacyIncomplete: playthrough.legacyIncomplete,
  };
}
