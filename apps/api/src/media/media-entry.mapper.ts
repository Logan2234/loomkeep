import { type MediaOwnershipStatus } from "@loomkeep/shared/enums";
import { isLoanActive, loanFields } from "../work/entry-loan.util";
import type { LibraryEntryResponseDto } from "./dto/library-entry-response.dto";
import type { ProgressResponseDto } from "./dto/progress-response.dto";
import { EntryWithMedia, toReplayDto } from "./media-entries.util";
import { toMediaItemDto } from "./media-item.mapper";
import { deriveStatus, normalizeAiringFinished } from "./status.util";

export function toEntryDto(
  entry: EntryWithMedia,
  progress: ProgressResponseDto | null,
  watchedAt: Date | null,
  rating: number | null,
  translatedTitle?: string,
): LibraryEntryResponseDto {
  const media = entry.mediaItem;
  const status = deriveStatus(
    media.type,
    progress,
    normalizeAiringFinished(media.status),
    entry.status,
    !!entry.rewatchStartedAt,
  );
  // Movies have no episode watches: fall back to when it was marked finished.
  const lastWatchedAt = watchedAt ?? entry.finishedAt;
  return {
    id: entry.id,
    mediaItem: toMediaItemDto(media, translatedTitle),
    status,
    rating,
    notes: entry.notes,
    favorite: entry.favorite,
    startedAt: entry.startedAt?.toISOString() ?? null,
    finishedAt: entry.finishedAt?.toISOString() ?? null,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
    lastWatchedAt: lastWatchedAt?.toISOString() ?? null,
    progress,
    ownershipStatus: entry.ownershipStatus as MediaOwnershipStatus,
    ownershipSource: entry.ownershipSource,
    ...loanFields(entry),
    loanActive: isLoanActive(entry),
    episodeAlertsMuted: entry.episodeAlertsMuted,
    rewatching: !!entry.rewatchStartedAt,
    ...(entry.movieReleaseReminderAt
      ? { movieReleaseAlertsEnabled: true }
      : {}),
    replays: entry.replays.map(toReplayDto),
  };
}
