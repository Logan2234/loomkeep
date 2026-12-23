import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  CreatorCreditKind,
  CreatorSource,
  type GameAddonKind,
  GameCompanyRole,
  type GameSearchViaKind,
  type GameVersionKind,
  StudioKind,
  type StudioWorkOrder,
} from "@loomkeep/shared/contracts";
import {
  Domain,
  GameSource,
  ReleaseDatePrecision,
} from "@loomkeep/shared/enums";
import { isReleaseUpcoming } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppException } from "../../common/app.exception";
import { chunk } from "../../common/array.util";
import { fetchJson } from "../../common/http.util";
import type { FranchisePageResponseDto } from "../../creators/dto/franchise-page-response.dto";
import type { CreatorWorkResponseDto } from "../../creators/dto/person-page-response.dto";
import type { StudioPageResponseDto } from "../../creators/dto/studio-page-response.dto";
import type { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import type { RatingResponseDto } from "../../media/dto/rating-response.dto";
import {
  type ProviderHttpClient,
  ProviderHttpService,
} from "../../quota/provider-http.service";
import type {
  GameFranchiseResponseDto,
  GameLanguageResponseDto,
} from "../dto/game-detail-response.dto";
import type {
  GameAddonResponseDto,
  GameVersionResponseDto,
} from "../dto/game-related-response.dto";
import type {
  GameSearchResultResponseDto,
  GameSearchViaResponseDto,
} from "../dto/game-search-response.dto";
import type { GameSummaryResponseDto } from "../dto/game-summary-response.dto";
import type { GameTimeToBeatResponseDto } from "../dto/game-time-to-beat-response.dto";
import type {
  GameCatalogProvider,
  ProviderGameDetails,
  ProviderGameSaga,
} from "./game-provider.types";
import { gameStoreLinks } from "./game-stores";
import { alpha2FromIsoNumeric } from "./iso-country";

export const IGDB_OAUTH_URL = "https://id.twitch.tv/oauth2/token";
const API_URL = "https://api.igdb.com/v4";
const IMG = "https://images.igdb.com/igdb/image/upload";
const IMAGE_SIZE = { cover: "cover_big", backdrop: "1080p" } as const;

function igdbImage(
  id: string,
  size: (typeof IMAGE_SIZE)[keyof typeof IMAGE_SIZE],
): string {
  return `${IMG}/t_${size}/${id}.jpg`;
}

// IGDB theme id for "Erotic" — our adult-content marker, mirroring TMDB
// `adult`. See https://api-docs.igdb.com (themes reference).
const EROTIC_THEME_ID = 42;

// Refresh the app-access token a minute before it actually expires, so a call
// never rides on a token that lapses mid-flight.
const TOKEN_SKEW_MS = 60 * 1000;

// IGDB caps usage at 4 requests/second and 8 concurrent requests. Serialising
// to one request every 260ms (a small margin over the 250ms floor) satisfies
// both — there's never more than one in flight — shared instance-wide across
// every user of this self-hosted origin, same model as MusicBrainz.
const MIN_REQUEST_INTERVAL_MS = 260;

interface IgdbImage {
  image_id: string;
}

// A game's place in a series (IGDB "collection"): type 1 is a main game
// ("Member"), 2 a spin-off.
interface IgdbCollectionMembership {
  collection: { id: number; name?: string };
  game?: IgdbGame;
}
const MAIN_GAME_MEMBERSHIP = 1;
// A base game, not a DLC, remaster, port or bundle.
const MAIN_GAME_TYPE = 0;
// IGDB `game_type`s split by what Loomkeep makes of them (CRE-10): content
// shown on its game's page only, and games with a page of their own that the
// page of the game they derive from links to. The rest (bundles, ports, mods,
// episodes, seasons, updates) never shows.
const ADDON_KINDS: Partial<Record<number, GameAddonKind>> = {
  1: "DLC",
  2: "EXPANSION",
  13: "PACK",
};
const VERSION_KINDS: Partial<Record<number, GameVersionKind>> = {
  [MAIN_GAME_TYPE]: "ORIGINAL",
  4: "STANDALONE_EXPANSION",
  8: "REMAKE",
  9: "REMASTER",
  10: "EXPANDED",
  12: "FORK",
};
const ADDON_ORDER: GameAddonKind[] = ["EXPANSION", "DLC", "PACK"];
const BUNDLE_GAME_TYPE = 3;
const PORT_GAME_TYPE = 11;
// Mods, episodes, seasons and updates. An edition IGDB mistyped as one of
// them (Sekiro GOTY is an "update") still has its `version_parent`.
const HIDDEN_GAME_TYPES = "5,6,7,14";
const ROUTE_FIELDS =
  "name, cover.image_id, first_release_date, themes, game_type, parent_game, version_parent";
// Editions of editions and ports of ports exist (RE4 Zeebo is a port of the
// mobile port): a few hops reach the tracked game, more means a loop.
const MAX_ROUTE_HOPS = 4;
const MAX_VIA_PER_RESULT = 2;
const RELATED_GAME_TYPES = [
  ...Object.keys(ADDON_KINDS),
  ...Object.keys(VERSION_KINDS),
].join(",");
const RELATED_FIELDS =
  "name, cover.image_id, first_release_date, release_dates.date, release_dates.date_format, game_type, parent_game, themes";
const COMPANY_FIELDS =
  "name, description, logo.image_id, country, start_date, parent.name, websites.url, websites.category, websites.type, developed, published";
const LISTED_GAME_FIELDS =
  "name, cover.image_id, first_release_date, game_type, themes, release_dates.date, release_dates.date_format";
const KNOWN_FOR_COUNT = 4;
export const LISTED_GAMES_PAGE = 20;
const FRANCHISE_CAROUSEL_SIZE = 20;
// IGDB has no picture of a franchise: its most rated games' covers stand in,
// for the largest ones found, the only ones likely shown.
const COVERED_FRANCHISES = 4;
const FRANCHISE_COVERS = 3;
// Companies or franchises a name search reads, before sorting them by size.
const NAME_MATCH_LIMIT = 50;
// Games IGDB hasn't dated or rated sort last in every order.
const LISTED_GAME_SORT: Record<StudioWorkOrder, string> = {
  known: "total_rating_count desc",
  newest: "first_release_date desc",
  oldest: "first_release_date asc",
};
const SAGA_GAME_FIELDS =
  "game.name, game.cover.image_id, game.first_release_date, game.game_type, game.themes, game.release_dates.date, game.release_dates.date_format";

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

interface IgdbWebsite {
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

interface IgdbGame {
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

interface IgdbCompany {
  id: number;
  name: string;
  description?: string;
  logo?: IgdbImage;
  country?: number; // ISO 3166-1 numeric.
  start_date?: number; // Unix seconds.
  parent?: { id: number; name: string };
  websites?: IgdbWebsite[];
  developed?: number[];
  published?: number[];
}

interface IgdbFranchisePage {
  id: number;
  name: string;
  games?: number[];
}

/** A company found by name, with how many games it developed and published. */
export interface IgdbCompanyMatch {
  id: string;
  name: string;
  logoUrl: string | null;
  /** ISO 3166-1 alpha-2. */
  country: string | null;
  developed: number;
  published: number;
}

/** A franchise found by name, with how many games IGDB files under it. */
export interface IgdbFranchiseMatch {
  id: string;
  name: string;
  gameCount: number;
  /** Its most rated games' covers, most rated first; only the largest have them. */
  coverUrls: string[];
}

/** An IGDB franchise's page, and the ids of its games to page through. */
export interface ProviderGameFranchise {
  page: FranchisePageResponseDto;
  gameIds: number[];
}

/** An IGDB company's page, and the ids of every game it worked on to page through. */
export interface ProviderGameCompany {
  page: StudioPageResponseDto;
  gameIds: Record<GameCompanyRole, number[]>;
}

// One row per game on `/game_time_to_beats`, times in seconds. A separate
// endpoint: `/games` has no field pointing to it, so it can't be expanded
// into the main query.
interface IgdbTimeToBeat {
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

interface TwitchToken {
  access_token: string;
  expires_in: number; // Seconds.
}

/**
 * Video games, from IGDB (Twitch/Amazon). IGDB authenticates through a Twitch
 * app-access token (OAuth client-credentials) and queries via Apicalypse — a
 * plain-text body POSTed to each endpoint. The token is cached until it nears
 * expiry.
 */
@Injectable()
export class IgdbProvider implements GameCatalogProvider {
  readonly source = GameSource.IGDB;

  private token: { value: string; expiresAt: number } | null = null;
  private readonly client: ProviderHttpClient;

  constructor(
    private readonly configService: ConfigService,
    http: ProviderHttpService,
  ) {
    this.client = http.client({
      provider: "igdb",
      sourceLabel: "IGDB",
      minIntervalMs: MIN_REQUEST_INTERVAL_MS,
    });
  }

  // Reuses the same "mode prefix inside the free-text query" convention as
  // OpenLibraryProvider's `author:"…"` search — no separate mode param on
  // the search endpoint, just a self-contained convention this provider
  // parses. Unlike `author:`, these aren't upstream syntax IGDB understands
  // itself: `studio`/`franchise` resolve to IGDB ids on a small side query
  // first, since Apicalypse has no single-string composite query form.
  private static readonly STUDIO_PREFIX = /^studio:"(.+)"$/i;
  private static readonly FRANCHISE_PREFIX = /^franchise:"(.+)"$/i;

  private static readonly SUMMARY_FIELDS =
    "name, cover.image_id, first_release_date, themes";

  async search(query: string): Promise<GameSearchResultResponseDto[]> {
    const studio = IgdbProvider.STUDIO_PREFIX.exec(query)?.[1];

    if (studio) {
      return this.resolveThenFilterGames(
        "/companies",
        studio,
        "involved_companies.company",
      );
    }

    const franchise = IgdbProvider.FRANCHISE_PREFIX.exec(query)?.[1];

    if (franchise) {
      return this.resolveThenFilterGames(
        "/franchises",
        franchise,
        "franchises",
      );
    }

    // Apicalypse strings are double-quoted; drop quotes from user input so they
    // cannot break out of the search literal.
    const safeQuery = query.replace(/"/g, "");
    // Every type but the hidden ones (IGDB deprecated the old `category`
    // field; filtering on it silently returns nothing): "phantom liberty" or
    // "witcher 3 goty" must find the game they belong to.
    const hits = await this.query<IgdbGame[]>(
      "/games",
      `search "${safeQuery}"; fields ${ROUTE_FIELDS}; where game_type != (${HIDDEN_GAME_TYPES}) | version_parent != null; limit 30;`,
    );
    return this.signpost(hits);
  }

  /**
   * Search hits as the games Loomkeep tracks (CRE-10): an add-on, edition or
   * port shows its game, a compilation the games it contains, each game once
   * and in the order IGDB ranked whatever led to it.
   */
  private async signpost(
    hits: IgdbGame[],
  ): Promise<GameSearchResultResponseDto[]> {
    const known = new Map(hits.map((g) => [g.id, g]));
    const compilations = hits.filter(isCompilation);
    const routed = hits.filter((g) => !isCompilation(g));
    const baseOf = await this.routeToBase(
      known,
      routed.map((g) => g.id),
    );
    const results = new Map<number, GameSearchResultResponseDto>();
    // Found by its own name: what else matched for it goes unsaid.
    const direct = new Set<number>();

    const add = (base: IgdbGame, via: GameSearchViaResponseDto | null) => {
      if (!hasOwnPage(base)) return;
      let result = results.get(base.id);

      if (!result) {
        result = {
          ...this.toSummary(base),
          kind: ownVersionKind(base),
          via: [],
        };
        results.set(base.id, result);
      }

      if (!via) direct.add(base.id);
      else if (result.via.length < MAX_VIA_PER_RESULT) result.via.push(via);
    };

    for (const hit of routed) {
      const base = known.get(baseOf.get(hit.id) ?? hit.id);
      if (!base) continue;
      add(base, base === hit ? null : viaFor(hit, base));
    }

    if (compilations.length > 0) {
      const members = await this.query<IgdbGame[]>(
        "/games",
        `fields ${ROUTE_FIELDS}, bundles; where bundles = (${compilations.map((c) => c.id).join(",")}); limit 100;`,
      );

      for (const compilation of compilations) {
        for (const member of members) {
          if (results.has(member.id)) continue;
          if (!member.bundles?.includes(compilation.id)) continue;
          add(member, { kind: "COMPILATION", title: compilation.name });
        }
      }
    }

    return [...results.values()].map((result) =>
      direct.has(Number(result.sourceId)) ? { ...result, via: [] } : result,
    );
  }

  /**
   * The game each id stands for once editions, ports and add-ons are
   * followed up (CRE-10), fetching the steps `known` lacks. An id whose
   * chain can't be climbed maps to the last game reached.
   */
  private async routeToBase(
    known: Map<number, IgdbGame>,
    ids: number[],
  ): Promise<Map<number, number>> {
    const climb = (id: number): number => {
      let current = id;

      for (let hop = 0; hop < MAX_ROUTE_HOPS; hop++) {
        const game = known.get(current);
        const up = game ? routeUp(game) : null;
        if (up === null) return current;
        current = up;
      }

      return current;
    };

    for (let round = 0; round <= MAX_ROUTE_HOPS; round++) {
      const missing = [...new Set(ids.map(climb))].filter(
        (id) => !known.has(id),
      );
      if (missing.length === 0) break;
      const rows = await this.query<IgdbGame[]>(
        "/games",
        `fields ${ROUTE_FIELDS}; where id = (${missing.join(",")}); limit 500;`,
      );
      if (rows.length === 0) break;
      for (const row of rows) known.set(row.id, row);
    }

    return new Map(ids.map((id) => [id, climb(id)]));
  }

  /**
   * Companies whose name holds the query, the most prolific first. Neither
   * `/companies` nor `/franchises` takes IGDB's `search` (see
   * {@link resolveThenFilterGames}), and a filter has no relevance order:
   * "nintendo" also matches Nintendo of Europe and 46 other companies.
   */
  async searchCompanies(query: string): Promise<IgdbCompanyMatch[]> {
    const companies = await this.query<IgdbCompany[]>(
      "/companies",
      `fields name, logo.image_id, country, developed, published; where name ~ *"${query.replace(/["\\]/g, "")}"*; limit ${NAME_MATCH_LIMIT};`,
    );
    return companies
      .map((company) => ({
        id: String(company.id),
        name: company.name,
        logoUrl: company.logo
          ? `${IMG}/t_logo_med/${company.logo.image_id}.png`
          : null,
        country:
          company.country !== undefined
            ? alpha2FromIsoNumeric(company.country)
            : null,
        developed: company.developed?.length ?? 0,
        published: company.published?.length ?? 0,
      }))
      .sort((a, b) => b.developed + b.published - (a.developed + a.published));
  }

  /** Franchises whose name holds the query, the largest first. */
  async searchFranchises(query: string): Promise<IgdbFranchiseMatch[]> {
    const franchises = await this.query<IgdbFranchisePage[]>(
      "/franchises",
      `fields name, games; where name ~ *"${query.replace(/["\\]/g, "")}"*; limit ${NAME_MATCH_LIMIT};`,
    );
    const largest = [...franchises]
      .sort((a, b) => (b.games?.length ?? 0) - (a.games?.length ?? 0))
      .slice(0, COVERED_FRANCHISES);
    const covers = await this.franchiseCovers(largest);

    return franchises
      .map((franchise) => ({
        id: String(franchise.id),
        name: franchise.name,
        gameCount: franchise.games?.length ?? 0,
        coverUrls: covers.get(franchise.id) ?? [],
      }))
      .sort((a, b) => b.gameCount - a.gameCount);
  }

  /** Each franchise's most rated games' covers, in one call for them all. */
  private async franchiseCovers(
    franchises: IgdbFranchisePage[],
  ): Promise<Map<number, string[]>> {
    const ids = [...new Set(franchises.flatMap((f) => f.games ?? []))];
    if (ids.length === 0) return new Map();

    const games = await this.query<
      { id: number; cover?: { image_id: string } }[]
    >(
      "/games",
      `fields cover.image_id; ${ownPageGamesFilter(ids, false)} & cover != null; sort total_rating_count desc; limit 500;`,
    );
    return new Map(
      franchises.map((franchise) => {
        const own = new Set(franchise.games);
        return [
          franchise.id,
          games
            .flatMap((game) =>
              own.has(game.id) && game.cover
                ? [`${IMG}/t_cover_small/${game.cover.image_id}.jpg`]
                : [],
            )
            .slice(0, FRANCHISE_COVERS),
        ];
      }),
    );
  }

  /**
   * Games by studio (developer/publisher) or franchise/series: resolve the
   * typed name to matching IGDB ids on a side entity first, then filter
   * games by that field — the whole query is the studio/franchise name, not
   * a title to text-match, same as "par auteur" replacing title search for
   * books.
   *
   * Neither `/companies` nor `/franchises` is in IGDB's `search`-capable
   * endpoint list (confirmed against the live API: "Searchable endpoints:
   * Characters, Collections, Games, Platforms, Themes" — querying either
   * with `search` either errors or silently returns []), so both resolve
   * the name with a `where name ~ *"…"*` fuzzy-contains filter instead.
   * `sort rating desc` gives a reasonable order since there's no `search`
   * relevance score once the query is a filter, not text.
   */
  private async resolveThenFilterGames(
    entityPath: string,
    name: string,
    gameWhereField: string,
  ): Promise<GameSearchResultResponseDto[]> {
    const safeName = name.replace(/"/g, "");
    const matches = await this.query<{ id: number }[]>(
      entityPath,
      `fields name; where name ~ *"${safeName}"*; limit 5;`,
    );
    if (matches.length === 0) return [];

    const ids = matches.map((m) => m.id).join(",");
    const games = await this.query<IgdbGame[]>(
      "/games",
      `fields ${IgdbProvider.SUMMARY_FIELDS}; where game_type = 0 & ${gameWhereField} = (${ids}); sort rating desc; limit 20;`,
    );
    return games.map((g) => ({ ...this.toSummary(g), kind: null, via: [] }));
  }

  private static readonly DETAIL_FIELDS =
    "name, slug, summary, storyline, game_type, parent_game, first_release_date, release_dates.date, release_dates.date_format, cover.image_id, artworks.image_id, screenshots.image_id, genres.name, platforms.name, themes, websites.url, websites.category, websites.type, external_games.url, language_supports.language.locale, language_supports.language_support_type.name, " +
    "similar_games.name, similar_games.cover.image_id, similar_games.first_release_date, similar_games.themes, similar_games.game_type, similar_games.version_parent, " +
    "involved_companies.company.id, involved_companies.company.name, involved_companies.developer, involved_companies.publisher, " +
    "game_modes.name, player_perspectives.name, " +
    "franchises.id, franchises.name, franchises.games.name, franchises.games.cover.image_id, franchises.games.first_release_date, franchises.games.themes, franchises.games.game_type, franchises.games.version_parent, franchises.games.total_rating_count, " +
    "videos.video_id, videos.name, age_ratings.rating_cover_url, " +
    "multiplayer_modes.campaigncoop, multiplayer_modes.onlinecoop, multiplayer_modes.offlinecoop, multiplayer_modes.splitscreen, multiplayer_modes.lancoop, " +
    "rating, rating_count, aggregated_rating, aggregated_rating_count";

  // What a stored GameItem keeps (see GameItemService.baseFields). The full
  // DETAIL_FIELDS nest every franchise's games and similar games: on 500
  // games at once, a payload that could outrun the HTTP timeout.
  private static readonly STORED_FIELDS =
    "name, summary, first_release_date, release_dates.date, release_dates.date_format, cover.image_id, artworks.image_id, genres.name, platforms.name, themes";

  async getDetails(sourceId: string): Promise<ProviderGameDetails> {
    // Number() alone keeps the Apicalypse query safe, but a non-numeric id
    // interpolates as `where id = NaN`, which IGDB rejects — surfacing a
    // malformed route as "catalogue unavailable" (502) instead of a 404.
    const id = Number(sourceId);

    if (!Number.isInteger(id) || id <= 0) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogItemNotFound,
        undefined,
        `Not an IGDB id: ${sourceId}`,
      );
    }

    const games = await this.query<IgdbGame[]>(
      "/games",
      `fields ${IgdbProvider.DETAIL_FIELDS}; where id = ${id};`,
    );
    const game = games[0];

    if (!game) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogItemNotFound,
        undefined,
        "Game not found on IGDB",
      );
    }

    const timesToBeat = await this.timesToBeat([id]);
    return {
      ...this.toDetails(game, timesToBeat.get(id) ?? null),
      ...(await this.relatedGames(game)),
    };
  }

  /**
   * The game's add-ons, and the games tied to it: its own remakes, remasters…
   * and, for a remake, its original and the original's other versions. One
   * query: the add-ons and versions all point at the game or its original
   * through `parent_game`. Editions (`version_parent`) are left out.
   */
  private async relatedGames(
    game: IgdbGame,
  ): Promise<Pick<ProviderGameDetails, "addons" | "otherVersions">> {
    const type = game.game_type ?? MAIN_GAME_TYPE;
    const original =
      type !== MAIN_GAME_TYPE && VERSION_KINDS[type]
        ? game.parent_game
        : undefined;
    const tied = original
      ? `parent_game = ${game.id} | id = ${original} | parent_game = ${original}`
      : `parent_game = ${game.id}`;
    const rows = await this.query<IgdbGame[]>(
      "/games",
      `fields ${RELATED_FIELDS}; where (${tied}) & game_type = (${RELATED_GAME_TYPES}) & version_parent = null & id != ${game.id}; sort first_release_date asc; limit 100;`,
    );
    const addons: GameAddonResponseDto[] = [];
    const otherVersions: GameVersionResponseDto[] = [];

    for (const row of rows) {
      const rowType = row.game_type ?? MAIN_GAME_TYPE;
      const addonKind = ADDON_KINDS[rowType];
      const versionKind = VERSION_KINDS[rowType];

      if (addonKind && row.parent_game === game.id) {
        const summary = this.toSummary(row);
        const { releaseDate, releaseDatePrecision } = firstRelease(row);
        addons.push({
          sourceId: summary.sourceId,
          title: addonTitle(game.name, row.name),
          kind: addonKind,
          year: summary.year,
          coverUrl: summary.coverUrl,
          upcoming: isReleaseUpcoming(
            releaseDate?.slice(0, 10) ?? null,
            releaseDatePrecision,
          ),
        });
      } else if (
        versionKind &&
        (row.id === original || rowType !== MAIN_GAME_TYPE)
      ) {
        otherVersions.push({ ...this.toSummary(row), kind: versionKind });
      }
    }

    addons.sort(
      (a, b) => ADDON_ORDER.indexOf(a.kind) - ADDON_ORDER.indexOf(b.kind),
    );
    otherVersions.sort(
      (a, b) => Number(b.kind === "ORIGINAL") - Number(a.kind === "ORIGINAL"),
    );
    return { addons, otherVersions };
  }

  /**
   * Batch details for many IGDB ids in two queries each 500 (IGDB's result
   * cap: the games, then their times to beat), used by the Steam import and
   * the stale-cache refresh so hundreds of games cost a couple of calls
   * instead of two per game. Only what a stored game keeps is filled in:
   * screenshots, similar games, franchise, ratings… come back empty.
   */
  async getDetailsByIds(ids: string[]): Promise<ProviderGameDetails[]> {
    const details: ProviderGameDetails[] = [];

    // A non-numeric id would land in the query as NaN and make IGDB reject the
    // whole batch — one bad row in an import shouldn't cost the other 499.
    for (const batch of chunk(ids.filter(isIgdbId), 500)) {
      const idList = batch.map((id) => Number(id)).join(",");
      const games = await this.query<IgdbGame[]>(
        "/games",
        `fields ${IgdbProvider.STORED_FIELDS}; where id = (${idList}); limit 500;`,
      );
      const timesToBeat = await this.timesToBeat(batch.map(Number));
      details.push(
        ...games.map((g) => this.toDetails(g, timesToBeat.get(g.id) ?? null)),
      );
    }

    return details;
  }

  /** The IGDB id behind a game page's slug (igdb.com/games/{slug}), if any. */
  async gameIdForSlug(slug: string): Promise<string | null> {
    // Quoted into an Apicalypse string literal: only IGDB's own slug alphabet
    // gets through, so a stray quote can't break out of it.
    if (!/^[a-z0-9-]+$/.test(slug)) return null;
    const [game] = await this.query<{ id: number }[]>(
      "/games",
      `fields id; where slug = "${slug}"; limit 1;`,
    );
    return game ? String(game.id) : null;
  }

  /**
   * Map Steam appids to IGDB ids via IGDB's external_games cross-reference.
   * (`external_game_source = 1` is Steam; the old `category` field is
   * deprecated and silently returns nothing.) Returns appid → IGDB id.
   */
  async matchSteamAppIds(appIds: string[]): Promise<Map<string, string>> {
    const byAppId = new Map<string, string>();

    // Appids are quoted into an Apicalypse string literal, so anything but
    // digits is dropped rather than escaped — Steam only ever issues numeric
    // appids, and a stray quote would otherwise break out of the literal.
    for (const batch of chunk(appIds.filter(isIgdbId), 500)) {
      const uidList = batch.map((id) => `"${id}"`).join(",");
      const rows = await this.query<{ game: number; uid: string }[]>(
        "/external_games",
        `fields game, uid; where external_game_source = 1 & uid = (${uidList}); limit 500;`,
      );

      for (const row of rows) {
        // First match wins; IGDB can list several rows per game/appid.
        if (!byAppId.has(row.uid)) byAppId.set(row.uid, String(row.game));
      }
    }

    // Skyrim VR and The Witcher 3 GOTY have their own appids: they import as
    // the game they are a port or an edition of (CRE-10).
    const known = new Map<number, IgdbGame>();
    const baseOf = await this.routeToBase(
      known,
      [...new Set(byAppId.values())].map(Number),
    );

    for (const [appId, igdbId] of byAppId) {
      const base = known.get(baseOf.get(Number(igdbId)) ?? Number(igdbId));
      if (base && hasOwnPage(base)) byAppId.set(appId, String(base.id));
    }

    return byAppId;
  }

  /** Times to beat by IGDB game id; a game under the threshold is absent. */
  private async timesToBeat(
    ids: number[],
  ): Promise<Map<number, GameTimeToBeatResponseDto>> {
    const rows = await this.query<IgdbTimeToBeat[]>(
      "/game_time_to_beats",
      `fields game_id, hastily, normally, completely, count; where game_id = (${ids.join(",")}); limit 500;`,
    );
    const byGame = new Map<number, GameTimeToBeatResponseDto>();

    for (const row of rows) {
      const timeToBeat = toTimeToBeat(row);
      if (timeToBeat) byGame.set(row.game_id, timeToBeat);
    }

    return byGame;
  }

  private toDetails(
    game: IgdbGame,
    timeToBeat: GameTimeToBeatResponseDto | null,
  ): ProviderGameDetails {
    const developerRefs = uniqueCompanies(game.involved_companies, "developer");
    const publisherRefs = uniqueCompanies(game.involved_companies, "publisher");

    return {
      summary: this.toSummary(game),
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
        game.websites?.find((w) => w.category === 1 || w.type === 1)?.url ??
        null,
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
        .map((g) => this.toSummary(g)),
      developers: developerRefs.map((c) => c.name),
      publishers: publisherRefs.map((c) => c.name),
      developerRefs,
      publisherRefs,
      gameModes: game.game_modes?.map((m) => m.name) ?? [],
      playerPerspectives: game.player_perspectives?.map((p) => p.name) ?? [],
      addons: [],
      otherVersions: [],
      franchises: this.franchisesOf(game),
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
  private franchisesOf(game: IgdbGame): GameFranchiseResponseDto[] {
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
          .map((mate) => this.toSummary(mate)),
      };
    });
  }

  private toSummary(game: IgdbGame): GameSummaryResponseDto {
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

  /**
   * The series a game is a main game of, kept to its main games in release
   * order — spin-offs, DLCs and remasters left out. When it belongs to a
   * series and to a part of one (Assassin's Creed and its Ezio trilogy), the
   * largest wins: IGDB doesn't reliably link a subseries to its parent. Null
   * when no series has two main games.
   */
  async getSaga(sourceId: string): Promise<ProviderGameSaga | null> {
    if (!isIgdbId(sourceId)) return null;
    const memberships = await this.query<IgdbCollectionMembership[]>(
      "/collection_memberships",
      `fields collection.id; where game = ${sourceId} & type = ${MAIN_GAME_MEMBERSHIP}; limit 20;`,
    );
    const collections = [...new Set(memberships.map((m) => m.collection.id))];
    let best: { id: number; title: string; games: IgdbGame[] } | null = null;

    for (const id of collections) {
      const rows = await this.query<IgdbCollectionMembership[]>(
        "/collection_memberships",
        `fields collection.name, ${SAGA_GAME_FIELDS}; where collection = ${id} & type = ${MAIN_GAME_MEMBERSHIP}; limit 500;`,
      );
      const games = rows.flatMap((row) =>
        row.game && row.game.game_type === MAIN_GAME_TYPE ? [row.game] : [],
      );

      if (!best || games.length > best.games.length) {
        best = { id, title: rows[0]?.collection.name ?? "", games };
      }
    }

    if (!best || best.games.length < 2) return null;
    const members = best.games
      .map((game) => ({ ...this.toSummary(game), ...firstRelease(game) }))
      // Undated announcements go last, in no particular order among them.
      .sort((a, b) =>
        (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999"),
      )
      .map((game) => ({
        ...game,
        releaseDate: game.releaseDate?.slice(0, 10) ?? null,
        upcoming: isReleaseUpcoming(
          game.releaseDate?.slice(0, 10) ?? null,
          game.releaseDatePrecision,
        ),
      }));
    return { key: `IGDB:${best.id}`, title: best.title, members };
  }

  /**
   * A company's identity, with how many of the games it developed and
   * published have a page of their own, and its most rated ones (developed
   * first). Adult games are left out of the counts unless allowed.
   */
  async getCompanyPage(
    id: string,
    allowAdult: boolean,
  ): Promise<ProviderGameCompany> {
    const [company] = isIgdbId(id)
      ? await this.query<IgdbCompany[]>(
          "/companies",
          `fields ${COMPANY_FIELDS}; where id = ${id};`,
        )
      : [];

    if (!company) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogStudioNotFound,
        undefined,
        `Company not found on IGDB: ${id}`,
      );
    }

    const gameIds = {
      [GameCompanyRole.DEVELOPED]: company.developed ?? [],
      [GameCompanyRole.PUBLISHED]: company.published ?? [],
    };
    const count = async (ids: number[]) =>
      ids.length === 0
        ? 0
        : (
            await this.query<{ count: number }>(
              "/games/count",
              `${ownPageGamesFilter(ids, allowAdult)};`,
            )
          ).count;
    const developedCount = await count(gameIds.DEVELOPED);
    const publishedCount = await count(gameIds.PUBLISHED);
    const knownFor = await this.getGamesByIds(
      developedCount > 0 ? gameIds.DEVELOPED : gameIds.PUBLISHED,
      "known",
      { offset: 0, limit: KNOWN_FOR_COUNT },
      allowAdult,
    );

    return {
      gameIds,
      page: {
        source: CreatorSource.IGDB,
        kind: StudioKind.COMPANY,
        id: String(company.id),
        name: company.name,
        // PNG keeps the logo's transparency.
        logoUrl: company.logo
          ? `${IMG}/t_logo_med/${company.logo.image_id}.png`
          : null,
        description: company.description?.trim() || null,
        headquarters: null,
        country:
          company.country !== undefined
            ? alpha2FromIsoNumeric(company.country)
            : null,
        homepage:
          company.websites?.find((w) => w.category === 1 || w.type === 1)
            ?.url ?? null,
        parent: company.parent
          ? {
              source: CreatorSource.IGDB,
              id: String(company.parent.id),
              name: company.parent.name,
            }
          : null,
        movieCount: 0,
        seriesCount: 0,
        developedCount,
        publishedCount,
        foundedYear:
          company.start_date !== undefined
            ? new Date(company.start_date * 1000).getUTCFullYear()
            : null,
        knownFor,
      },
    };
  }

  /**
   * A franchise's name, how many of its games have a page of their own, and
   * the most rated of them. Adult games are left out unless allowed.
   */
  async getFranchisePage(
    id: string,
    allowAdult: boolean,
  ): Promise<ProviderGameFranchise> {
    const [franchise] = isIgdbId(id)
      ? await this.query<IgdbFranchisePage[]>(
          "/franchises",
          `fields name, games; where id = ${id};`,
        )
      : [];

    if (!franchise) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogFranchiseNotFound,
        undefined,
        `Franchise not found on IGDB: ${id}`,
      );
    }

    const gameIds = franchise.games ?? [];
    const gameCount =
      gameIds.length === 0
        ? 0
        : (
            await this.query<{ count: number }>(
              "/games/count",
              `${ownPageGamesFilter(gameIds, allowAdult)};`,
            )
          ).count;
    const knownFor = await this.getGamesByIds(
      gameIds,
      "known",
      { offset: 0, limit: KNOWN_FOR_COUNT },
      allowAdult,
    );

    return {
      gameIds,
      page: {
        source: CreatorSource.IGDB,
        id: String(franchise.id),
        name: franchise.name,
        // IGDB has no picture of a franchise: its best known game's cover stands in.
        coverUrl: knownFor.find((game) => game.coverUrl)?.coverUrl ?? null,
        gameCount,
        knownFor,
      },
    };
  }

  /** A slice of the given games that have a page of their own. */
  async getGamesByIds(
    ids: number[],
    order: StudioWorkOrder,
    slice: { offset: number; limit: number },
    allowAdult: boolean,
  ): Promise<CreatorWorkResponseDto[]> {
    if (ids.length === 0) return [];
    const games = await this.query<IgdbGame[]>(
      "/games",
      `fields ${LISTED_GAME_FIELDS}; ${ownPageGamesFilter(ids, allowAdult)}; sort ${LISTED_GAME_SORT[order]}; limit ${slice.limit}; offset ${slice.offset};`,
    );
    return games.map((game) => this.toCompanyWork(game));
  }

  private toCompanyWork(game: IgdbGame): CreatorWorkResponseDto {
    const summary = this.toSummary(game);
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

  /** POST an Apicalypse query to an IGDB endpoint with a valid access token. */
  private async query<T>(path: string, body: string): Promise<T> {
    const headers: Record<string, string> = {
      "Client-ID": this.configService.getOrThrow<string>("TWITCH_CLIENT_ID"),
      Accept: "application/json",
    };
    return this.client.fetchJson<T>(
      `${API_URL}${path}`,
      { method: "POST", headers, body },
      {
        // Per attempt, retries included, after the client's throttle (IGDB's
        // 4 req/s): the token, which a 401 below has dropped if Twitch
        // revoked it early.
        beforeAttempt: async () => {
          headers.Authorization = `Bearer ${await this.accessToken()}`;
        },
        isRetryable: (status) => {
          if (status === 401) {
            this.token = null;
            return true;
          }

          return status === 429 || status >= 500;
        },
      },
    );
  }

  /**
   * Covers of the most rated base games out these last two years, adult ones
   * left out: IGDB's closest thing to what's popular right now.
   */
  async popularCovers(): Promise<string[]> {
    const since = Math.floor(Date.now() / 1000) - 2 * 365 * 24 * 60 * 60;
    const games = await this.query<IgdbGame[]>(
      "/games",
      `fields cover.image_id, themes; where game_type = 0 & cover != null & first_release_date > ${since}; sort total_rating_count desc; limit 20;`,
    );
    return games.flatMap((g) =>
      g.cover?.image_id && !g.themes?.includes(EROTIC_THEME_ID)
        ? [igdbImage(g.cover.image_id, IMAGE_SIZE.cover)]
        : [],
    );
  }

  /**
   * The most rated base games of all time, adult ones left out: what a
   * newcomer has most likely played, for the starter deck (UX-09).
   */
  async mostRatedGames(
    offset: number,
    limit: number,
  ): Promise<GameSummaryResponseDto[]> {
    const games = await this.query<IgdbGame[]>(
      "/games",
      `fields name, cover.image_id, first_release_date, themes; where game_type = 0 & cover != null; sort total_rating_count desc; limit ${limit}; offset ${offset};`,
    );
    return games
      .map((game) => this.toSummary(game))
      .filter((game) => !game.isAdult);
  }

  /** Cached Twitch app-access token, fetched (or refreshed) on demand. */
  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt - TOKEN_SKEW_MS > Date.now()) {
      return this.token.value;
    }

    // Credentials go in the form body, never the query string: a URL travels
    // through every access log and proxy on the way out, and this one carries
    // the client secret.
    const body = new URLSearchParams({
      client_id: this.configService.getOrThrow<string>("TWITCH_CLIENT_ID"),
      client_secret: this.configService.getOrThrow<string>(
        "TWITCH_CLIENT_SECRET",
      ),
      grant_type: "client_credentials",
    });

    const token = await fetchJson<TwitchToken>(
      IGDB_OAUTH_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      },
      { sourceLabel: "Twitch token" },
    );
    this.token = {
      value: token.access_token,
      expiresAt: Date.now() + token.expires_in * 1000,
    };
    return this.token.value;
  }
}

/** Seconds to whole minutes, with IGDB's 0 read as "no data". */
function secondsToMinutes(seconds: number | undefined): number | null {
  return seconds && seconds > 0 ? Math.round(seconds / 60) : null;
}

function toTimeToBeat(row: IgdbTimeToBeat): GameTimeToBeatResponseDto | null {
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
function firstRelease(game: IgdbGame): {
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
function isCompilation(game: IgdbGame): boolean {
  return (
    game.game_type === BUNDLE_GAME_TYPE && game.version_parent === undefined
  );
}

/** The game an edition, port or add-on belongs to; null for any other. */
function routeUp(game: IgdbGame): number | null {
  if (game.version_parent !== undefined) return game.version_parent;
  const type = game.game_type ?? MAIN_GAME_TYPE;

  if (type === PORT_GAME_TYPE || ADDON_KINDS[type] !== undefined) {
    return game.parent_game ?? null;
  }

  return null;
}

function viaFor(hit: IgdbGame, base: IgdbGame): GameSearchViaResponseDto {
  const kind: GameSearchViaKind =
    hit.version_parent !== undefined
      ? "EDITION"
      : hit.game_type === PORT_GAME_TYPE
        ? "PORT"
        : "ADDON";
  return { kind, title: addonTitle(base.name, hit.name) };
}

/** Remake, remaster…: null for an original game, which needs no label. */
function ownVersionKind(game: IgdbGame): GameVersionKind | null {
  const kind = VERSION_KINDS[game.game_type ?? MAIN_GAME_TYPE];
  return kind === undefined || kind === "ORIGINAL" ? null : kind;
}

// The same games `hasOwnPage` keeps: no DLC, edition, port or mod.
function ownPageGamesFilter(ids: number[], allowAdult: boolean): string {
  const adult = allowAdult ? "" : ` & themes != (${EROTIC_THEME_ID})`;
  return `where id = (${ids.join(",")}) & game_type = (${Object.keys(VERSION_KINDS).join(",")}) & version_parent = null${adult}`;
}

function hasOwnPage(game: IgdbGame): boolean {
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

function isIgdbId(id: string): boolean {
  return /^\d+$/.test(id);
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
