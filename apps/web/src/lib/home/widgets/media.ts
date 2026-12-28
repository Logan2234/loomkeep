import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";
import { episodeLabel } from "#lib/work/episode-label.js";
import type { MediaType } from "@loomkeep/shared/enums";
import { progressPercent, workPath } from "@loomkeep/shared/rules";

export const epCode = (e: { seasonNumber: number; episodeNumber: number }) =>
  episodeLabel(e.seasonNumber, e.episodeNumber);

export const mediaHref = (item: { type: MediaType; sourceId: string }) =>
  workPath({ domain: "MEDIA", type: item.type, sourceId: item.sourceId });

export function entryPct(e: LibraryEntryDto): number {
  return progressPercent(e.progress);
}

export const episodesLeft = (e: LibraryEntryDto): number =>
  e.progress
    ? Math.max(0, e.progress.totalEpisodes - e.progress.watchedEpisodes)
    : 0;

/** "4 episodes left". */
export function leftLabel(e: LibraryEntryDto): string {
  const count = episodesLeft(e);
  return count > 1 ? m.home_left_many({ count }) : m.home_left_one({ count });
}

/** "S4 E7, 4 left" for a show, "Movie, 2 h 46" for a film. */
export function stepShort(e: LibraryEntryDto): string {
  const next = e.progress?.nextEpisode;
  return next
    ? m.home_next_left({ code: epCode(next), count: episodesLeft(e) })
    : typeAndLength(e);
}

/** "S4 E7, Vegetables", or the film's length. */
export function stepNamed(e: LibraryEntryDto): string {
  const next = e.progress?.nextEpisode;
  if (!next) return typeAndLength(e);
  return next.title ? `${epCode(next)}, ${next.title}` : epCode(next);
}

export function typeAndLength({ mediaItem }: LibraryEntryDto): string {
  const type = MEDIA_TYPE_LABEL[mediaItem.type];
  return mediaItem.runtimeMin
    ? `${type}, ${formatRuntime(mediaItem.runtimeMin)}`
    : type;
}
