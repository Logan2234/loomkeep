import type { WorkDomain } from "../catalog/work-domains";
import type { MediaType } from "../enums";

// The pages both apps link to. These paths are stored (notifications,
// activity, messages): changing their format breaks the links already saved.

type SectionDomain = Exclude<WorkDomain, "MEDIA">;

/** A work as its page names it: its domain and its id in the catalogue's source. */
export type WorkPage =
  | { domain: "MEDIA"; type: MediaType; sourceId: string }
  | { domain: SectionDomain; sourceId: string };

/** `/app/media/series/95396`, `/app/games/1942`… */
export function workPath(work: WorkPage): string {
  return work.domain === "MEDIA"
    ? `/app/media/${work.type.toLowerCase()}/${work.sourceId}`
    : `/app/${work.domain.toLowerCase()}/${work.sourceId}`;
}

/** Exactly a work page's path: no query, no fragment. */
export const WORK_PATH =
  /^\/app\/(?:media\/(movie|series|anime)|(games|books|music|podcasts))\/([^/?#\s]+)$/;

/** The work a path from {@link workPath} names; null for any other page. */
export function parseWorkPath(path: string): WorkPage | null {
  const match = WORK_PATH.exec(path);
  if (!match) return null;
  const [, type, section, sourceId] = match;
  return type
    ? { domain: "MEDIA", type: type.toUpperCase() as MediaType, sourceId }
    : { domain: section.toUpperCase() as SectionDomain, sourceId };
}

export function profilePath(username: string): string {
  return `/app/u/${encodeURIComponent(username)}`;
}

export function listPath(id: string): string {
  return `/app/lists/${id}`;
}
