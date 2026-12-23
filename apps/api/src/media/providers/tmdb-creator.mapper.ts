import {
  CreatorCreditKind,
  CreatorGroupKey,
  CreatorSource,
  StudioKind,
} from "@loomkeep/shared/contracts";
import { Domain, MediaType } from "@loomkeep/shared/enums";
import type {
  CreatorWorkResponseDto,
  PersonPageResponseDto,
} from "../../work/dto/person-page-response.dto";
import type { StudioPageResponseDto } from "../../work/dto/studio-page-response.dto";
import {
  IMAGE_SIZE,
  tmdbImage,
  type TmdbMovieResult,
  type TmdbTvResult,
  toMovieSummary,
  toTvSummary,
} from "./tmdb.mapper";

/** One entry of a person's `combined_credits` (movie or TV credit). */
type TmdbCreditItem = (TmdbMovieResult | TmdbTvResult) & {
  media_type: "movie" | "tv";
  popularity?: number;
  genre_ids?: number[];
  episode_count?: number;
};

type TmdbCastCredit = TmdbCreditItem & { character?: string | null };

type TmdbCrewCredit = TmdbCreditItem & {
  department?: string;
  job?: string;
};

export interface TmdbPersonDetails {
  id: number;
  name: string;
  biography?: string | null;
  birthday?: string | null;
  deathday?: string | null;
  place_of_birth?: string | null;
  profile_path?: string | null;
  homepage?: string | null;
  known_for_department?: string | null;
  also_known_as?: string[];
  external_ids?: { imdb_id?: string | null; wikidata_id?: string | null };
  combined_credits?: { cast?: TmdbCastCredit[]; crew?: TmdbCrewCredit[] };
}

// TMDB's crew departments, as `known_for_department` and credits name them.
// Any department not listed (Costume & Make-Up, Visual Effects, Lighting…)
// lands in CREW.
const TMDB_DEPARTMENTS: Record<string, CreatorGroupKey> = {
  Acting: CreatorGroupKey.ACTING,
  Directing: CreatorGroupKey.DIRECTING,
  Writing: CreatorGroupKey.WRITING,
  Production: CreatorGroupKey.PRODUCTION,
  Sound: CreatorGroupKey.SOUND,
  Camera: CreatorGroupKey.CAMERA,
  Editing: CreatorGroupKey.EDITING,
  Art: CreatorGroupKey.ART,
};

const GROUP_ORDER: CreatorGroupKey[] = Object.values(CreatorGroupKey);

const departmentGroup = (department: string | undefined): CreatorGroupKey =>
  (department && TMDB_DEPARTMENTS[department]) || CreatorGroupKey.CREW;

/** One `/search/person` result. */
export interface TmdbPersonSearchResult {
  id: number;
  name: string;
  profile_path?: string | null;
  known_for_department?: string | null;
  popularity?: number;
  known_for?: {
    title?: string;
    name?: string;
    poster_path?: string | null;
    adult?: boolean;
  }[];
}

/** One `/search/company` result. */
export interface TmdbCompanySearchResult {
  id: number;
  name: string;
  logo_path?: string | null;
  origin_country?: string | null;
}

/** A person found by name, with what tells namesakes apart. */
export interface TmdbPersonMatch {
  id: string;
  name: string;
  photoUrl: string | null;
  role: CreatorGroupKey | null;
  knownFor: string[];
  /** The posters of the titles they're known for, 18+ ones left out. */
  coverUrls: string[];
  /** TMDB's popularity score: how well known the person is. */
  popularity: number;
}

/** A production company found by name. */
export interface TmdbCompanyMatch {
  id: string;
  name: string;
  logoUrl: string | null;
  /** ISO 3166-1 alpha-2. */
  country: string | null;
}

const MATCH_KNOWN_FOR = 2;

export function toPersonMatch(p: TmdbPersonSearchResult): TmdbPersonMatch {
  return {
    id: String(p.id),
    name: p.name,
    photoUrl: p.profile_path
      ? tmdbImage(p.profile_path, IMAGE_SIZE.profile)
      : null,
    role: p.known_for_department
      ? departmentGroup(p.known_for_department)
      : null,
    knownFor: (p.known_for ?? [])
      .map((work) => (work.title ?? work.name ?? "").trim())
      .filter(Boolean)
      .slice(0, MATCH_KNOWN_FOR),
    coverUrls: (p.known_for ?? []).flatMap((work) =>
      work.poster_path && !work.adult
        ? [tmdbImage(work.poster_path, IMAGE_SIZE.poster)]
        : [],
    ),
    popularity: p.popularity ?? 0,
  };
}

export function toCompanyMatch(c: TmdbCompanySearchResult): TmdbCompanyMatch {
  return {
    id: String(c.id),
    name: c.name,
    logoUrl: c.logo_path ? tmdbImage(c.logo_path, IMAGE_SIZE.logo) : null,
    country: c.origin_country || null,
  };
}

/**
 * A person's page with every credit TMDB lists, short films and appearances
 * as themselves included: how to present those is the page's call. Library
 * statuses are left null for the caller to fill.
 */
export function toPersonPage(
  p: TmdbPersonDetails,
  today: string,
  shortFilmIds: ReadonlySet<string>,
): PersonPageResponseDto {
  const groups = new Map<
    CreatorGroupKey,
    Map<string, CreatorWorkResponseDto>
  >();

  const workIn = (key: CreatorGroupKey, credit: TmdbCreditItem) => {
    const works = groups.get(key) ?? new Map<string, CreatorWorkResponseDto>();
    groups.set(key, works);
    const id = `${credit.media_type}:${credit.id}`;
    const existing = works.get(id);
    if (existing) return existing;
    const work = toCreatorWork(credit, today);
    works.set(id, work);
    return work;
  };

  for (const credit of p.combined_credits?.cast ?? []) {
    const work = workIn(CreatorGroupKey.ACTING, credit);
    const character = credit.character?.trim();

    // The same role can be listed once per season or alias.
    if (character && !work.character?.split(" / ").includes(character)) {
      work.character = work.character
        ? `${work.character} / ${character}`
        : character;
    }

    work.episodeCount = maxCount(work.episodeCount, credit.episode_count);
  }

  for (const credit of p.combined_credits?.crew ?? []) {
    const work = workIn(departmentGroup(credit.department), credit);
    if (credit.job && !work.jobs.includes(credit.job))
      work.jobs.push(credit.job);
    work.episodeCount = maxCount(work.episodeCount, credit.episode_count);
  }

  const knownFor = p.known_for_department
    ? departmentGroup(p.known_for_department)
    : null;

  return {
    source: CreatorSource.TMDB,
    id: String(p.id),
    name: p.name,
    photoUrl: p.profile_path
      ? tmdbImage(p.profile_path, IMAGE_SIZE.profileLarge)
      : null,
    photoCredit: null,
    descriptionSource: null,
    isGroup: false,
    description: p.biography?.trim() || null,
    birthday: p.birthday || null,
    deathday: p.deathday || null,
    placeOfBirth: p.place_of_birth || null,
    knownFor,
    alsoKnownAs: p.also_known_as ?? [],
    imdbId: p.external_ids?.imdb_id || null,
    wikidataId: p.external_ids?.wikidata_id || null,
    homepage: p.homepage?.trim() || null,
    groups: [...groups.entries()]
      .map(([key, works]) => ({
        key,
        works: [...works.values()]
          .map((work) => ({
            ...work,
            kind: creditKind(key, work, shortFilmIds),
          }))
          .sort(byReleaseDate),
      }))
      .sort(
        (a, b) =>
          Number(b.key === knownFor) - Number(a.key === knownFor) ||
          countWorks(b.works) - countWorks(a.works) ||
          GROUP_ORDER.indexOf(a.key) - GROUP_ORDER.indexOf(b.key),
      ),
    rareCount: 0,
  };
}

function toCreatorWork(
  credit: TmdbCreditItem,
  today: string,
): CreatorWorkResponseDto {
  const summary =
    credit.media_type === "movie"
      ? toMovieSummary(credit as TmdbMovieResult)
      : toTvSummary(credit as TmdbTvResult);
  const releaseDate =
    (credit.media_type === "movie"
      ? (credit as TmdbMovieResult).release_date
      : (credit as TmdbTvResult).first_air_date) || null;

  return {
    domain: Domain.MEDIA,
    type: summary.type,
    sourceId: summary.sourceId,
    title: summary.title,
    year: summary.year,
    releaseDate,
    coverUrl: summary.coverUrl,
    isAdult: summary.isAdult,
    jobs: [],
    character: null,
    episodeCount: null,
    genreIds: credit.genre_ids ?? [],
    upcoming: !releaseDate || releaseDate > today,
    kind: CreatorCreditKind.WORK,
    editionCount: null,
    versionKind: null,
    series: null,
    status: null,
  };
}

// "Self", "Self - Guest", "Himself (archive footage)"…
const AS_ONESELF = /^(self|himself|herself|themselves)\b/i;

const TMDB_DOCUMENTARY = 99;

function creditKind(
  group: CreatorGroupKey,
  work: CreatorWorkResponseDto,
  shortFilmIds: ReadonlySet<string>,
): CreatorCreditKind {
  const documentary = work.genreIds.includes(TMDB_DOCUMENTARY);

  if (group === CreatorGroupKey.ACTING) {
    // A documentary credit with no character is the person being filmed.
    const asOneself = work.character
      ? AS_ONESELF.test(work.character)
      : documentary;

    if (asOneself) {
      if (work.type !== MediaType.MOVIE) return CreatorCreditKind.TV_APPEARANCE;
      return documentary
        ? CreatorCreditKind.DOCUMENTARY
        : CreatorCreditKind.CAMEO;
    }
  } else if (work.jobs.length > 0 && work.jobs.every((j) => j === "Thanks")) {
    return CreatorCreditKind.THANKS;
  }

  return work.type === MediaType.MOVIE && shortFilmIds.has(work.sourceId)
    ? CreatorCreditKind.SHORT
    : CreatorCreditKind.WORK;
}

/** The works a group counts, appearances and mentions left out. */
function countWorks(works: CreatorWorkResponseDto[]): number {
  return works.filter(
    (w) =>
      w.kind === CreatorCreditKind.WORK || w.kind === CreatorCreditKind.SHORT,
  ).length;
}

function maxCount(
  current: number | null,
  next: number | undefined,
): number | null {
  if (!next) return current;
  return current === null ? next : Math.max(current, next);
}

/** Oldest first; an undated work is an announcement and goes last. */
function byReleaseDate(
  a: CreatorWorkResponseDto,
  b: CreatorWorkResponseDto,
): number {
  if (a.releaseDate === b.releaseDate) return a.title.localeCompare(b.title);
  if (!a.releaseDate) return 1;
  if (!b.releaseDate) return -1;
  return a.releaseDate < b.releaseDate ? -1 : 1;
}

/** `/company/{id}` or `/network/{id}`: the fields a studio page reads. */
export interface TmdbStudio {
  id: number;
  name: string;
  description?: string | null;
  headquarters?: string | null;
  homepage?: string | null;
  origin_country?: string | null;
  logo_path?: string | null;
  parent_company?: { id: number; name: string } | null;
}

/** A title from a studio's catalogue, as a creator page lists it. */
export function toStudioWork(
  result: TmdbMovieResult | TmdbTvResult,
  type: MediaType,
  today: string,
): CreatorWorkResponseDto {
  return toCreatorWork(
    {
      ...result,
      media_type: type === MediaType.MOVIE ? "movie" : "tv",
    } as TmdbCreditItem,
    today,
  );
}

export function toStudioPage(
  kind: StudioKind,
  studio: TmdbStudio,
  counts: { movies: number; series: number },
  knownFor: CreatorWorkResponseDto[],
): StudioPageResponseDto {
  return {
    source: CreatorSource.TMDB,
    kind,
    id: String(studio.id),
    name: studio.name,
    logoUrl: studio.logo_path
      ? tmdbImage(studio.logo_path, IMAGE_SIZE.logoLarge)
      : null,
    description: studio.description?.trim() || null,
    headquarters: studio.headquarters?.trim() || null,
    country: studio.origin_country || null,
    homepage: studio.homepage?.trim() || null,
    parent: studio.parent_company
      ? {
          source: CreatorSource.TMDB,
          id: String(studio.parent_company.id),
          name: studio.parent_company.name,
        }
      : null,
    movieCount: counts.movies,
    seriesCount: counts.series,
    developedCount: 0,
    publishedCount: 0,
    foundedYear: null,
    knownFor,
  };
}
