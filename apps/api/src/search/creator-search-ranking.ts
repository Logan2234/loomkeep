import { CreatorSearchKind, CreatorSource } from "@loomkeep/shared/contracts";
import type { OpenLibraryAuthorMatch } from "../books/providers/open-library.provider";
import type {
  IgdbCompanyMatch,
  IgdbFranchiseMatch,
} from "../games/providers/igdb.provider";
import type {
  TmdbCompanyMatch,
  TmdbPersonMatch,
} from "../media/providers/tmdb-creator.mapper";
import type { MusicArtistMatch } from "../music/providers/music-provider.types";
import type { CreatorSearchHitResponseDto } from "./dto/creator-search-response.dto";
import { foldForSearch } from "./work-search-ranking";

/** Each catalogue's answer; null when it failed, wasn't asked or is off. */
export interface CreatorMatches {
  people: TmdbPersonMatch[] | null;
  studios: TmdbCompanyMatch[] | null;
  authors: OpenLibraryAuthorMatch[] | null;
  gameCompanies: IgdbCompanyMatch[] | null;
  franchises: IgdbFranchiseMatch[] | null;
  artists: MusicArtistMatch[] | null;
}

export type CreatorSearchScope = "all" | "people";

// Below these, a match is a namesake or too obscure to show above the works:
// "dune" finds 81 TMDB people, none of them under 1, and authors of up to 62
// works (Le Guin has 253, Tolkien 346); "zelda", fan sites of 4 to 7 games.
const MIN_POPULARITY = 1;
const MIN_AUTHOR_WORKS = 100;
const MIN_COMPANY_GAMES = 10;
const MIN_FRANCHISE_GAMES = 2;
// "daft punk" also finds tribute bands of one or two releases.
const MIN_ARTIST_RELEASE_GROUPS = 5;
const MIN_ARTIST_SCORE = 95;

/** Hits kept per source and kind, strong and weak apart. */
const PER_GROUP = 2;
/** People kept per source when only people are searched. */
const PEOPLE_PER_SOURCE = 6;

type Hit = CreatorSearchHitResponseDto;

const fold = (value: string) =>
  foldForSearch(value).replace(/\s+/g, " ").trim();

const blank = {
  imageUrl: null,
  covers: [],
  role: null,
  knownFor: [],
  country: null,
  developer: false,
  publisher: false,
} satisfies Partial<Hit>;

// After a name exactly as typed: people, then franchises, then studios.
const KIND_ORDER = [
  CreatorSearchKind.PERSON,
  CreatorSearchKind.FRANCHISE,
  CreatorSearchKind.STUDIO,
];

/**
 * The creators worth showing for a query, strong matches first: a studio or
 * franchise named exactly as typed, then people, franchises and studios.
 * Weak matches follow, for when no work matches.
 */
export function rankCreators(
  query: string,
  matches: CreatorMatches,
  scope: CreatorSearchScope,
): Hit[] {
  const typed = fold(query);
  const startsWithQuery = (name: string) => fold(name).startsWith(typed);
  // Open Library also matches other fields: "pixar" finds Disney Enterprises.
  const holdsQuery = (name: string) =>
    typed.split(" ").every((word) => fold(name).includes(word));

  const people: Hit[] = (matches.people ?? []).map((p) => ({
    ...blank,
    source: CreatorSource.TMDB,
    id: p.id,
    kind: CreatorSearchKind.PERSON,
    name: p.name,
    imageUrl: p.photoUrl,
    role: p.role,
    knownFor: p.knownFor,
    covers: p.coverUrls,
    strong: p.popularity >= MIN_POPULARITY,
  }));

  const authors: Hit[] = mostWorksPerName(matches.authors ?? []).map((a) => ({
    ...blank,
    source: CreatorSource.OPEN_LIBRARY,
    id: a.id,
    kind: CreatorSearchKind.PERSON,
    name: a.name,
    imageUrl: a.photoUrl,
    knownFor: a.topWork ? [a.topWork] : [],
    strong: a.workCount >= MIN_AUTHOR_WORKS && holdsQuery(a.name),
  }));

  const artists: Hit[] = (matches.artists ?? []).map((a) => ({
    ...blank,
    source: CreatorSource.MUSICBRAINZ,
    id: a.id,
    kind: CreatorSearchKind.PERSON,
    name: a.name,
    knownFor: a.topReleaseGroup ? [a.topReleaseGroup] : [],
    strong:
      holdsQuery(a.name) &&
      (a.releaseGroupCount !== null
        ? a.releaseGroupCount >= MIN_ARTIST_RELEASE_GROUPS
        : (a.score ?? 0) >= MIN_ARTIST_SCORE),
  }));

  if (scope === "people") {
    return strongFirst([
      ...people.slice(0, PEOPLE_PER_SOURCE),
      ...authors.slice(0, PEOPLE_PER_SOURCE),
      ...artists.slice(0, PEOPLE_PER_SOURCE),
    ]);
  }

  // TMDB doesn't rank companies ("warner" lists "ware\ner" first): only the
  // first one with a logo and a name starting as typed is likely the studio
  // meant, "Dune" rather than "Dune Films".
  const meant = (matches.studios ?? []).find(
    (s) => s.logoUrl !== null && startsWithQuery(s.name),
  );
  const studios: Hit[] = (matches.studios ?? []).map((s) => ({
    ...blank,
    source: CreatorSource.TMDB,
    id: s.id,
    kind: CreatorSearchKind.STUDIO,
    name: s.name,
    imageUrl: s.logoUrl,
    country: s.country,
    strong: s === meant,
  }));

  const gameCompanies: Hit[] = (matches.gameCompanies ?? []).map((c) => ({
    ...blank,
    source: CreatorSource.IGDB,
    id: c.id,
    kind: CreatorSearchKind.STUDIO,
    name: c.name,
    imageUrl: c.logoUrl,
    country: c.country,
    developer: c.developed > 0,
    publisher: c.published > 0,
    strong:
      c.developed + c.published >= MIN_COMPANY_GAMES && startsWithQuery(c.name),
  }));

  const franchises: Hit[] = (matches.franchises ?? []).map((f) => ({
    ...blank,
    source: CreatorSource.IGDB,
    id: f.id,
    kind: CreatorSearchKind.FRANCHISE,
    name: f.name,
    covers: f.coverUrls,
    strong: f.gameCount >= MIN_FRANCHISE_GAMES,
  }));

  const groups = [people, authors, artists, franchises, studios, gameCompanies];
  const kept = groups.flatMap((group) => [
    ...group.filter((hit) => hit.strong).slice(0, PER_GROUP),
    ...group.filter((hit) => !hit.strong).slice(0, PER_GROUP),
  ]);
  const rank = (hit: Hit) =>
    fold(hit.name) === typed ? 0 : KIND_ORDER.indexOf(hit.kind) + 1;

  return strongFirst(kept.sort((a, b) => rank(a) - rank(b)));
}

function strongFirst(hits: Hit[]): Hit[] {
  return [...hits.filter((h) => h.strong), ...hits.filter((h) => !h.strong)];
}

/**
 * One author per name: Open Library can hold one writer under several
 * records, the one with the most works is the one meant.
 */
function mostWorksPerName(
  authors: OpenLibraryAuthorMatch[],
): OpenLibraryAuthorMatch[] {
  const best = new Map<string, OpenLibraryAuthorMatch>();

  for (const author of authors) {
    const key = fold(author.name);
    const known = best.get(key);
    if (!known || author.workCount > known.workCount) best.set(key, author);
  }

  return authors.filter((author) => best.get(fold(author.name)) === author);
}
