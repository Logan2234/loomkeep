import type {
  CreatorRefDto,
  CreatorWorkDto,
} from "#lib/api/generated/contracts.js";
import type { CreatorSource, StudioKind } from "@loomkeep/shared/contracts";

// The sources whose people have a page so far: IGDB's stay plain names until
// theirs ship.
const SOURCES_WITH_PERSON_PAGE: ReadonlySet<CreatorSource> = new Set([
  "tmdb",
  "openlibrary",
  "musicbrainz",
]);

/** The only place a person page's URL is built; null when there's no page. */
export function creatorHref(
  ref: Pick<CreatorRefDto, "source" | "id">,
): string | null {
  return SOURCES_WITH_PERSON_PAGE.has(ref.source)
    ? `/app/people/${ref.source}/${encodeURIComponent(ref.id)}`
    : null;
}

/** A production company's, a network's or a game company's page: TMDB keeps the first two apart. */
export function studioHref(
  kind: StudioKind,
  ref: Pick<CreatorRefDto, "source" | "id">,
): string | null {
  const id = encodeURIComponent(ref.id);

  if (ref.source === "igdb") {
    return kind === "COMPANY" ? `/app/studios/igdb/${id}` : null;
  }

  if (ref.source !== "tmdb") return null;
  const route = kind === "NETWORK" ? "networks" : "studios";
  return `/app/${route}/tmdb/${id}`;
}

/** A game franchise's page. */
export function franchiseHref(ref: Pick<CreatorRefDto, "source" | "id">) {
  return `/app/franchises/${ref.source}/${encodeURIComponent(ref.id)}`;
}

/** The page of a work listed on a creator's page: a book's, a game's, or a film's or series'. */
export function workHref(work: CreatorWorkDto): string {
  if (work.domain === "BOOKS") return `/app/books/${work.sourceId}`;
  if (work.domain === "GAMES") return `/app/games/${work.sourceId}`;
  if (work.domain === "MUSIC") return `/app/music/${work.sourceId}`;
  return `/app/media/${work.type?.toLowerCase()}/${work.sourceId}`;
}
