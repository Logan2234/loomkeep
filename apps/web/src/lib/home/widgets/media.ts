import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
import type { MediaType } from "@loomkeep/shared/enums";
import { episodeCode, progressPercent, workPath } from "@loomkeep/shared/rules";

export const epCode = (e: { seasonNumber: number; episodeNumber: number }) =>
  episodeCode(e.seasonNumber, e.episodeNumber);

export const mediaHref = (item: { type: MediaType; sourceId: string }) =>
  workPath({ domain: "MEDIA", type: item.type, sourceId: item.sourceId });

export function entryPct(e: LibraryEntryDto): number {
  return progressPercent(e.progress);
}
