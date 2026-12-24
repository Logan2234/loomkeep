import {
  CreatorCreditKind,
  CreatorSource,
  type GameAddonKind,
  type GameSearchViaKind,
  type GameVersionKind,
} from "@loomkeep/shared/contracts";
import {
  Domain,
  GameSource,
  ReleaseDatePrecision,
} from "@loomkeep/shared/enums";
import { isReleaseUpcoming } from "@loomkeep/shared/rules";
import type { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import type { RatingResponseDto } from "../../media/dto/rating-response.dto";
import type { CreatorWorkResponseDto } from "../../work/dto/person-page-response.dto";
import type {
  GameFranchiseResponseDto,
  GameLanguageResponseDto,
} from "../dto/game-detail-response.dto";
import type { GameSearchViaResponseDto } from "../dto/game-search-response.dto";
import type { GameSummaryResponseDto } from "../dto/game-summary-response.dto";
import type { GameTimeToBeatResponseDto } from "../dto/game-time-to-beat-response.dto";
import type { ProviderGameDetails } from "./game-provider.types";
import { gameStoreLinks } from "./game-stores";

// A base game, not a DLC, remaster, port or bundle.
export const MAIN_GAME_TYPE = 0;

// IGDB `game_type`s split by what Loomkeep makes of them (CRE-10): content
// shown on its game's page only, and games with a page of their own that the
// page of the game they derive from links to. The rest (bundles, ports, mods,
// episodes, seasons, updates) never shows.
export const ADDON_KINDS: Partial<Record<number, GameAddonKind>> = {
  1: "DLC",
  2: "EXPANSION",
  13: "PACK",
};

export const IMG = "https://images.igdb.com/igdb/image/upload";

export const IMAGE_SIZE = { cover: "cover_big", backdrop: "1080p" } as const;

export function igdbImage(
  id: string,
  size: (typeof IMAGE_SIZE)[keyof typeof IMAGE_SIZE],
): string {
  return `${IMG}/t_${size}/${id}.jpg`;
}

// IGDB theme id for "Erotic" — our adult-content marker, mirroring TMDB
// `adult`. See https://api-docs.igdb.com (themes reference).
export const EROTIC_THEME_ID = 42;

export interface IgdbImage {
  image_id: string;
}

// A game's place in a series (IGDB "collection"): type 1 is a main game
// ("Member"), 2 a spin-off.
export interface IgdbCollectionMembership {
  collection: { id: number; name?: string };
  game?: IgdbGame;
}

export const VERSION_KINDS: Partial<Record<number, GameVersionKind>> = {
  [MAIN_GAME_TYPE]: "ORIGINAL",
  4: "STANDALONE_EXPANSION",
  8: "REMAKE",
  9: "REMASTER",
  10: "EXPANDED",
  12: "FORK",
};

// Mods, episodes, seasons and updates. An edition IGDB mistyped as one of
// them (Sekiro GOTY is an "update") still has its `version_parent`.
export const HIDDEN_GAME_TYPES = "5,6,7,14";

const FRANCHISE_CAROUSEL_SIZE = 20;

// One release per platform and region. `date_format` says how much of `date`
// is real: 0 the day, 1 the month, 2 the year, 3–6 a quarter (Q1–Q4), 7 none.
interface IgdbReleaseDate {
  date?: number; // Unix seconds.
  date_format?: number;
}

interface IgdbNamed {
  name: string;
}

interface IgdbLanguageSupport {
  language?: { locale?: string };
  // "Audio", "Subtitles" or "Interface".
  language_support_type?: { name?: string };
}

export interface IgdbWebsite {
  url: string;
  // Official site is category 1 (legacy) / type 1 (newer enum); IGDB is
  // migrating from `category` to `type`, so we read both.
  category?: number;
  type?: number;
}

interface IgdbInvolvedCompany {
  company?: { id: number; name: string };
  developer?: boolean;
  publisher?: boolean;
}

interface IgdbFranchise {
  id: number;
  name: string;
  games?: IgdbGame[];
}

interface IgdbVideo {
  video_id: string;
  name?: string;
}

interface IgdbAgeRating {
  rating_cover_url?: string;
}

// One entry per platform the game supports; the boolean flags are OR-combined
// across entries since we don't display multiplayer modes per platform.
interface IgdbMultiplayerMode {
  campaigncoop?: boolean;
  onlinecoop?: boolean;
  offlinecoop?: boolean;
  splitscreen?: boolean;
  lancoop?: boolean;
}

export interface IgdbGame {
  id: number;
  name: string;
  slug?: string;
  summary?: string;
  storyline?: string;
  first_release_date?: number; // Unix seconds.
  release_dates?: IgdbReleaseDate[];
  game_type?: number;
  // An id unless expanded: the game a DLC, remake or port derives from.
  parent_game?: number;
  // Set on an edition (Game of the Year, Deluxe…) of another game.
  version_parent?: number;
  // The compilations and editions that contain this game.
  bundles?: number[];
  cover?: IgdbImage;
  artworks?: IgdbImage[];
  screenshots?: IgdbImage[];
  genres?: IgdbNamed[];
  platforms?: IgdbNamed[];
  themes?: number[];
  websites?: IgdbWebsite[];
  external_games?: { url?: string }[];
  language_supports?: IgdbLanguageSupport[];
  similar_games?: IgdbGame[];
  involved_companies?: IgdbInvolvedCompany[];
  game_modes?: IgdbNamed[];
  player_perspectives?: IgdbNamed[];
  franchises?: IgdbFranchise[];
  videos?: IgdbVideo[];
  age_ratings?: IgdbAgeRating[];
  multiplayer_modes?: IgdbMultiplayerMode[];
  // Both 0–100. `rating` is IGDB's own user-submitted score; `aggregated_rating`
  // is IGDB's aggregate of external critic reviews.
  rating?: number;
  aggregated_rating?: number;
  rating_count?: number;
  aggregated_rating_count?: number;
  // How many ratings, user and critic: how known the game is.
  total_rating_count?: number;
}

// One row per game on `/game_time_to_beats`, times in seconds. A separate
// endpoint: `/games` has no field pointing to it, so it can't be expanded
// into the main query.
export interface IgdbTimeToBeat {
  game_id: number;
  hastily?: number;
  normally?: number;
  completely?: number;
  count?: number;
}

// Below this many player submissions, an "average" is one person's run and
// reads as an authoritative figure it isn't — shown as nothing instead.
const MIN_TIME_TO_BEAT_SUBMISSIONS = 3;

// IGDB computes this list itself (genre/theme/franchise co-occurrence); it can
// run long, so the detail page only shows the top handful.
const MAX_SIMILAR_GAMES = 10;

// Capped so the lightbox gallery stays a quick browse, not an endless scroll.
const MAX_SCREENSHOTS = 12;

const BUNDLE_GAME_TYPE = 3;

const PORT_GAME_TYPE = 11;

/** Seconds to whole minutes, with IGDB's 0 read as "no data". */
export function toGameDetails(
  game: IgdbGame,
  timeToBeat: GameTimeToBeatResponseDto | null,
): ProviderGameDetails {
  const developerRefs = uniqueCompanies(game.involved_companies, "developer");
  const publisherRefs = uniqueCompanies(game.involved_companies, "publisher");

  return {
    summary: toGameSummary(game),
    overview: game.summary ?? null,
    backdropUrl: game.artworks?.[0]
      ? igdbImage(game.artworks[0].image_id, IMAGE_SIZE.backdrop)
      : null,
    screenshots: (game.screenshots ?? [])
      .slice(0, MAX_SCREENSHOTS)
      .map((s) => igdbImage(s.image_id, IMAGE_SIZE.backdrop)),
    genres: game.genres?.map((g) => g.name) ?? [],
    platforms: game.platforms?.map((p) => p.name) ?? [],
    ...firstRelease(game),
    website:
      game.websites?.find((w) => w.category === 1 || w.type === 1)?.url ?? null,
    languages: gameLanguages(game.language_supports ?? []),
    // External games carry store links that websites lack (GOG, the
    // current Epic URL…).
    stores: gameStoreLinks([
      ...(game.websites ?? []).map((w) => w.url),
      ...(game.external_games ?? []).flatMap((e) => (e.url ? [e.url] : [])),
    ]),
    similarGames: (game.similar_games ?? [])
      .filter(hasOwnPage)
      .slice(0, MAX_SIMILAR_GAMES)
      .map((g) => toGameSummary(g)),
    developers: developerRefs.map((c) => c.name),
    publishers: publisherRefs.map((c) => c.name),
    developerRefs,
    publisherRefs,
    gameModes: game.game_modes?.map((m) => m.name) ?? [],
    playerPerspectives: game.player_perspectives?.map((p) => p.name) ?? [],
    addons: [],
    otherVersions: [],
    franchises: franchisesOf(game),
    ratings: toRatings(game),
    externalIds: [{ source: GameSource.IGDB, externalId: String(game.id) }],
    storyline: game.storyline ?? null,
    trailerVideoId: pickTrailer(game.videos),
    ageRatingImageUrls: uniqueAgeRatingImages(game.age_ratings),
    multiplayerModes: multiplayerModeLabels(game.multiplayer_modes),
    timeToBeat,
  };
}

/**
 * Each franchise the game belongs to, with its best known other games.
 * Capped: Mario's has hundreds, which its own page lists.
 */
function franchisesOf(game: IgdbGame): GameFranchiseResponseDto[] {
  return uniqueRefs(game.franchises ?? []).map((ref) => {
    const franchise = game.franchises!.find((f) => String(f.id) === ref.id);
    return {
      ...ref,
      games: (franchise?.games ?? [])
        .filter((mate) => mate.id !== game.id && hasOwnPage(mate))
        .sort(
          (a, b) => (b.total_rating_count ?? 0) - (a.total_rating_count ?? 0),
        )
        .slice(0, FRANCHISE_CAROUSEL_SIZE)
        .map((mate) => toGameSummary(mate)),
    };
  });
}

export function toGameSummary(game: IgdbGame): GameSummaryResponseDto {
  return {
    source: GameSource.IGDB,
    sourceId: String(game.id),
    title: game.name,
    year: game.first_release_date
      ? new Date(game.first_release_date * 1000).getUTCFullYear()
      : null,
    coverUrl: game.cover
      ? igdbImage(game.cover.image_id, IMAGE_SIZE.cover)
      : null,
    isAdult: game.themes?.includes(EROTIC_THEME_ID) ?? false,
  };
}

export function toCompanyWork(game: IgdbGame): CreatorWorkResponseDto {
  const summary = toGameSummary(game);
  const release = firstRelease(game);
  const releaseDate = release.releaseDate?.slice(0, 10) ?? null;
  return {
    domain: Domain.GAMES,
    type: null,
    sourceId: summary.sourceId,
    title: summary.title,
    year: summary.year,
    releaseDate,
    coverUrl: summary.coverUrl,
    isAdult: summary.isAdult,
    jobs: [],
    character: null,
    episodeCount: null,
    genreIds: [],
    upcoming: isReleaseUpcoming(releaseDate, release.releaseDatePrecision),
    kind: CreatorCreditKind.WORK,
    editionCount: null,
    series: null,
    versionKind: ownVersionKind(game),
    status: null,
  };
}

function secondsToMinutes(seconds: number | undefined): number | null {
  return seconds && seconds > 0 ? Math.round(seconds / 60) : null;
}

export function toTimeToBeat(
  row: IgdbTimeToBeat,
): GameTimeToBeatResponseDto | null {
  const submissions = row.count ?? 0;
  if (submissions < MIN_TIME_TO_BEAT_SUBMISSIONS) return null;

  const timeToBeat = {
    hastilyMin: secondsToMinutes(row.hastily),
    normallyMin: secondsToMinutes(row.normally),
    completelyMin: secondsToMinutes(row.completely),
    submissions,
  };
  const hasAny =
    timeToBeat.hastilyMin !== null ||
    timeToBeat.normallyMin !== null ||
    timeToBeat.completelyMin !== null;
  return hasAny ? timeToBeat : null;
}

/** IGDB's own user rating + critic aggregate (both 0–100), when present. */
function toRatings(game: IgdbGame): RatingResponseDto[] {
  const ratings: RatingResponseDto[] = [];
  const url = game.slug ? `https://www.igdb.com/games/${game.slug}` : undefined;

  if (game.rating !== null && game.rating !== undefined) {
    ratings.push({
      source: "IGDB",
      score: `${Math.round(game.rating)}%${voteSuffix(game.rating_count)}`,
      url,
    });
  }

  if (game.aggregated_rating !== null && game.aggregated_rating !== undefined) {
    ratings.push({
      source: "Critiques",
      score: `${Math.round(game.aggregated_rating)}%${voteSuffix(game.aggregated_rating_count)}`,
      url,
    });
  }

  return ratings;
}

function voteSuffix(count: number | undefined): string {
  return count ? ` (${count})` : "";
}

/** Release periods, in IGDB's `date_format` order: the day, the month, the year. */
const PERIOD_FORMATS: Record<number, ReleaseDatePrecision> = {
  0: ReleaseDatePrecision.DAY,
  1: ReleaseDatePrecision.MONTH,
  2: ReleaseDatePrecision.YEAR,
  3: ReleaseDatePrecision.QUARTER,
  4: ReleaseDatePrecision.QUARTER,
  5: ReleaseDatePrecision.QUARTER,
  6: ReleaseDatePrecision.QUARTER,
};

const TBD_FORMAT = 7;

const PRECISION_RANK: ReleaseDatePrecision[] = [
  ReleaseDatePrecision.DAY,
  ReleaseDatePrecision.MONTH,
  ReleaseDatePrecision.QUARTER,
  ReleaseDatePrecision.YEAR,
];

/** The first and last day of the period one IGDB release date stands for. */
function releasePeriod(
  date: number,
  format: number,
): { start: Date; end: Date } {
  const stamp = new Date(date * 1000);
  const year = stamp.getUTCFullYear();
  const day = (month: number, d: number) => new Date(Date.UTC(year, month, d));

  switch (PERIOD_FORMATS[format]) {
    case ReleaseDatePrecision.MONTH:
      return {
        start: day(stamp.getUTCMonth(), 1),
        end: day(stamp.getUTCMonth() + 1, 0),
      };

    case ReleaseDatePrecision.QUARTER: {
      const first = (format - 3) * 3;
      return { start: day(first, 1), end: day(first + 3, 0) };
    }

    case ReleaseDatePrecision.YEAR:
      return { start: day(0, 1), end: day(11, 31) };

    default: {
      const only = day(stamp.getUTCMonth(), stamp.getUTCDate());
      return { start: only, end: only };
    }
  }
}

/**
 * The game's first release across platforms and regions, dated to the first
 * day of its period — IGDB stamps "2028" December 31st and "Q4 2027" the
 * quarter's last day. Releases are compared by the end of their period, so a
 * vague "2026" never wins over a real day inside it.
 */
export function firstRelease(game: IgdbGame): {
  releaseDate: string | null;
  releaseDatePrecision: ReleaseDatePrecision | null;
} {
  const dated = (game.release_dates ?? []).flatMap((r) =>
    r.date !== undefined &&
    r.date_format !== undefined &&
    PERIOD_FORMATS[r.date_format]
      ? [
          {
            ...releasePeriod(r.date, r.date_format),
            precision: PERIOD_FORMATS[r.date_format],
          },
        ]
      : [],
  );
  const [first] = dated.sort(
    (a, b) =>
      a.end.getTime() - b.end.getTime() ||
      PRECISION_RANK.indexOf(a.precision) - PRECISION_RANK.indexOf(b.precision),
  );

  if (first) {
    return {
      releaseDate: first.start.toISOString(),
      releaseDatePrecision: first.precision,
    };
  }

  if (game.release_dates?.some((r) => r.date_format === TBD_FORMAT)) {
    return {
      releaseDate: null,
      releaseDatePrecision: ReleaseDatePrecision.TBD,
    };
  }

  return {
    releaseDate: game.first_release_date
      ? new Date(game.first_release_date * 1000).toISOString()
      : null,
    releaseDatePrecision: null,
  };
}

/** Prefer a video whose name mentions "trailer"; else the first IGDB lists. */
function pickTrailer(videos: IgdbVideo[] | undefined): string | null {
  if (!videos || videos.length === 0) return null;
  const trailer = videos.find((v) => /trailer/i.test(v.name ?? ""));
  return (trailer ?? videos[0]).video_id;
}

/** Age rating badge images (ESRB/PEGI/…), normalised to absolute URLs. */
function uniqueAgeRatingImages(ratings: IgdbAgeRating[] | undefined): string[] {
  const urls = (ratings ?? [])
    .map((r) => r.rating_cover_url)
    .filter((url): url is string => !!url)
    .map((url) => (url.startsWith("//") ? `https:${url}` : url));
  return [...new Set(urls)];
}

/**
 * Human-readable multiplayer modes, OR-combined across IGDB's per-platform
 * entries. Left in English to match the untranslated style of the other
 * catalog fields (genres, platforms, game modes all pass through as-is).
 */
function multiplayerModeLabels(
  modes: IgdbMultiplayerMode[] | undefined,
): string[] {
  const any = (key: keyof IgdbMultiplayerMode) =>
    (modes ?? []).some((m) => m[key]);
  const labels: string[] = [];
  if (any("campaigncoop")) labels.push("Campaign co-op");
  if (any("onlinecoop")) labels.push("Online co-op");
  if (any("offlinecoop")) labels.push("Local co-op");
  if (any("splitscreen")) labels.push("Split screen");
  if (any("lancoop")) labels.push("LAN co-op");
  return labels;
}

/** Distinct companies with the given role (developer/publisher), in order. */
function uniqueCompanies(
  companies: IgdbInvolvedCompany[] | undefined,
  role: "developer" | "publisher",
): CreatorRefResponseDto[] {
  return uniqueRefs(
    (companies ?? []).flatMap((c) => (c[role] && c.company ? [c.company] : [])),
  );
}

/** One ref per IGDB id, first occurrence kept. */
function uniqueRefs(
  entities: { id: number; name: string }[],
): CreatorRefResponseDto[] {
  const seen = new Set<number>();
  return entities
    .filter((e) => (seen.has(e.id) ? false : seen.add(e.id)))
    .map((e) => ({
      source: CreatorSource.IGDB,
      id: String(e.id),
      name: e.name,
    }));
}

/** Whether a raw id is a plausible IGDB/Steam numeric id, safe to interpolate. */
/**
 * A game with a page of its own: not an add-on, edition, port or update.
 * Nested games read without `game_type` (older rows) count as games.
 */
export function isCompilation(game: IgdbGame): boolean {
  return (
    game.game_type === BUNDLE_GAME_TYPE && game.version_parent === undefined
  );
}

/** The game an edition, port or add-on belongs to; null for any other. */
export function routeUp(game: IgdbGame): number | null {
  if (game.version_parent !== undefined) return game.version_parent;
  const type = game.game_type ?? MAIN_GAME_TYPE;

  if (type === PORT_GAME_TYPE || ADDON_KINDS[type] !== undefined) {
    return game.parent_game ?? null;
  }

  return null;
}

export function viaFor(
  hit: IgdbGame,
  base: IgdbGame,
): GameSearchViaResponseDto {
  const kind: GameSearchViaKind =
    hit.version_parent !== undefined
      ? "EDITION"
      : hit.game_type === PORT_GAME_TYPE
        ? "PORT"
        : "ADDON";
  return { kind, title: addonTitle(base.name, hit.name) };
}

/** Remake, remaster…: null for an original game, which needs no label. */
export function ownVersionKind(game: IgdbGame): GameVersionKind | null {
  const kind = VERSION_KINDS[game.game_type ?? MAIN_GAME_TYPE];
  return kind === undefined || kind === "ORIGINAL" ? null : kind;
}

export function hasOwnPage(game: IgdbGame): boolean {
  return (
    game.version_parent === undefined &&
    VERSION_KINDS[game.game_type ?? MAIN_GAME_TYPE] !== undefined
  );
}

/** "The Witcher 3: Wild Hunt - Blood and Wine" on its game's page: "Blood and Wine". */
export function addonTitle(gameTitle: string, addonName: string): string {
  if (!addonName.startsWith(gameTitle)) return addonName;
  const rest = addonName
    .slice(gameTitle.length)
    .replace(/^\s*[:\-–—]\s*/, "")
    .trim();
  return rest || addonName;
}

/** IGDB's language rows folded to one per locale, in IGDB's order. */
function gameLanguages(rows: IgdbLanguageSupport[]): GameLanguageResponseDto[] {
  const byLocale = new Map<string, GameLanguageResponseDto>();

  for (const row of rows) {
    const locale = row.language?.locale;
    const kind = row.language_support_type?.name;
    if (!locale || !kind) continue;

    const language = byLocale.get(locale) ?? {
      locale,
      interface: false,
      subtitles: false,
      audio: false,
    };
    if (kind === "Interface") language.interface = true;
    else if (kind === "Subtitles") language.subtitles = true;
    else if (kind === "Audio") language.audio = true;
    byLocale.set(locale, language);
  }

  return [...byLocale.values()];
}
