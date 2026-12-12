import type { PremiereNetwork } from "@loomkeep/shared/catalog";
import {
  ErrorCode,
  PREMIERE_NETWORKS,
  regionalLocale,
} from "@loomkeep/shared/catalog";
import type { PagedResult } from "@loomkeep/shared/contracts";
import { StudioKind, StudioWorkOrder } from "@loomkeep/shared/contracts";
import { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppException } from "../../common/app.exception";
import { mapWithConcurrency } from "../../common/concurrency.util";
import { utcDateKey } from "../../common/date.util";
import type {
  CreatorWorkResponseDto,
  PersonPageResponseDto,
} from "../../creators/dto/person-page-response.dto";
import type { StudioPageResponseDto } from "../../creators/dto/studio-page-response.dto";
import {
  ProviderHttpService,
  type ProviderHttpClient,
} from "../../quota/provider-http.service";
import type { CastDetailResponseDto } from "../dto/cast-detail-response.dto";
import type { EpisodeMediaResponseDto } from "../dto/episode-media-response.dto";
import type { MediaExtrasResponseDto } from "../dto/media-extras-response.dto";
import type { MediaSagaResponseDto } from "../dto/media-saga-response.dto";
import type { MediaSummaryResponseDto } from "../dto/media-summary-response.dto";
import type { PremiereResponseDto } from "../dto/premiere-response.dto";
import type { SeasonImagesResponseDto } from "../dto/season-images-response.dto";
import type { WatchProviderResponseDto } from "../dto/watch-provider-response.dto";
import { OmdbService } from "../omdb.service";
import type {
  CatalogProvider,
  ProviderMediaDetails,
  ProviderSeason,
} from "./provider.types";
import {
  isTmdbAnime,
  TMDB_ANIMATION_GENRE_ID,
  tmdbPosterUrl,
  toCastDetail,
  toCompanyMatch,
  toEpisodeMedia,
  toExtras,
  toMovieDetails,
  toMovieSagaMember,
  toMovieSummary,
  toPersonMatch,
  toPersonPage,
  toPremiere,
  toSeasonImages,
  toStudioPage,
  toStudioWork,
  toTvDetails,
  toTvSeason,
  toTvSummary,
  toWatchProviders,
  type TmdbCollection,
  type TmdbCompanyMatch,
  type TmdbCompanySearchResult,
  type TmdbDiscoverPage,
  type TmdbEpisodeMedia,
  type TmdbExtras,
  type TmdbFindResult,
  type TmdbMovieDetails,
  type TmdbMovieResult,
  type TmdbPersonDetails,
  type TmdbPersonMatch,
  type TmdbPersonSearchResult,
  type TmdbPremiereResult,
  type TmdbSeasonDetails,
  type TmdbSeasonImages,
  type TmdbStudio,
  type TmdbTvDetails,
  type TmdbTvResult,
  type TmdbWatchProvider,
} from "./tmdb.mapper";

export const TMDB_API_URL = "https://api.themoviedb.org/3";
// TMDB answers 429 past roughly 40 to 50 requests per second per IP; the
// instance stays under it, imports included.
const MIN_REQUEST_INTERVAL_MS = 25;

// Discover's "popularity" follows this week's trend: an A24 page would open
// on its latest releases. The vote count reads as how known a title is.
const STUDIO_SORT: Record<StudioWorkOrder, Record<"movie" | "tv", string>> = {
  known: { movie: "vote_count.desc", tv: "vote_count.desc" },
  newest: { movie: "primary_release_date.desc", tv: "first_air_date.desc" },
  oldest: { movie: "primary_release_date.asc", tv: "first_air_date.asc" },
};
// Discover serves no page past 500.
const DISCOVER_MAX_PAGE = 500;
const STUDIO_KNOWN_FOR = 4;

// The provider lists barely move: a day-old copy spares two TMDB calls each
// time someone opens their services settings.
const WATCH_LIST_TTL_MS = 24 * 60 * 60 * 1000;

const GALLERY_TTL_MS = 6 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
// Eight weeks of premieres; TMDB dates the further ones as they get announced.
const PREMIERE_DAYS = 57;
const PREMIERE_TTL_MS = 6 * 60 * 60 * 1000;
// A network airs a few premieres a week: three pages of 20 cover eight weeks.
const PREMIERE_MAX_PAGES = 3;
const GALLERY_CACHE_SIZE = 500;

// The search page's discovery shelves. A page is cached per service and
// region, not per user, so people sharing a service share its pages.
const DISCOVER_RECENT_DAYS = 90;
const DISCOVER_TTL_MS = 6 * 60 * 60 * 1000;
const DISCOVER_CACHE_SIZE = 2000;
// What counts as "on my services", the same offers as the library filter.
const SUBSCRIPTION_OFFERS = "flatrate|free|ads";
// Kids, news, reality, soap, talk.
const NON_FICTION_TV_GENRES = "10762,10763,10764,10766,10767";

/** A title of a discovery shelf, with TMDB's popularity to merge lists by. */
type RankedSummary = MediaSummaryResponseDto & { popularity: number };
export interface DiscoverPage {
  items: RankedSummary[];
  hasMore: boolean;
}

// The Academy's definition of a short film.
const SHORT_FILM_MAX_MINUTES = 40;
// 20 films a page: past 100 shorts the rest stay listed as works.
const SHORT_FILM_MAX_PAGES = 5;
const SEASON_FETCH_CONCURRENCY = 4;

/** Films and (western) series, from The Movie Database. */
@Injectable()
export class TmdbProvider implements CatalogProvider {
  readonly source = CatalogSource.TMDB;
  private readonly logger = new Logger(TmdbProvider.name);

  // Episode and season galleries barely move either, and a panel tends to
  // be reopened while browsing a season.
  private readonly galleries = new Map<
    string,
    {
      fetchedAt: number;
      media: EpisodeMediaResponseDto | SeasonImagesResponseDto;
    }
  >();

  private readonly watchProviderLists = new Map<
    string,
    { fetchedAt: number; providers: WatchProviderResponseDto[] }
  >();

  private watchRegions: { fetchedAt: number; codes: string[] } | null = null;
  private readonly premieres = new Map<
    string,
    { fetchedAt: number; items: PremiereResponseDto[] }
  >();

  private readonly discoverPages = new Map<
    string,
    { fetchedAt: number; page: DiscoverPage }
  >();

  constructor(
    private readonly configService: ConfigService,
    private readonly omdb: OmdbService,
    http: ProviderHttpService,
  ) {
    this.client = http.client({
      provider: "tmdb",
      sourceLabel: "TMDB",
      minIntervalMs: MIN_REQUEST_INTERVAL_MS,
    });
  }

  private readonly client: ProviderHttpClient;

  /** Every provider JustWatch lists in a region, the most used there first. */
  async listWatchProviders(
    region: string,
  ): Promise<WatchProviderResponseDto[]> {
    const cached = this.watchProviderLists.get(region);

    if (cached && Date.now() - cached.fetchedAt < WATCH_LIST_TTL_MS) {
      return cached.providers;
    }

    // Films and series have a list each: some services only carry one kind.
    const [movie, tv] = await Promise.all(
      ["movie", "tv"].map((kind) =>
        this.get<{ results?: TmdbWatchProvider[] }>(
          `/watch/providers/${kind}`,
          { watch_region: region },
        ),
      ),
    );
    const byId = new Map<number, TmdbWatchProvider>();

    for (const provider of [...(movie.results ?? []), ...(tv.results ?? [])]) {
      byId.set(provider.provider_id, provider);
    }

    const rank = (p: TmdbWatchProvider) =>
      p.display_priorities?.[region] ??
      p.display_priority ??
      Number.MAX_SAFE_INTEGER;
    const providers = toWatchProviders(
      [...byId.values()].sort((a, b) => rank(a) - rank(b)),
    );

    this.watchProviderLists.set(region, { fetchedAt: Date.now(), providers });
    return providers;
  }

  /** ISO 3166-1 codes of the countries JustWatch covers. */
  async listWatchRegions(): Promise<string[]> {
    if (
      this.watchRegions &&
      Date.now() - this.watchRegions.fetchedAt < WATCH_LIST_TTL_MS
    ) {
      return this.watchRegions.codes;
    }

    const data = await this.get<{ results?: { iso_3166_1: string }[] }>(
      "/watch/providers/regions",
      {},
    );
    const codes = (data.results ?? []).map((r) => r.iso_3166_1);

    this.watchRegions = { fetchedAt: Date.now(), codes };
    return codes;
  }

  async search(
    query: string,
    type?: MediaType,
    page = 1,
    lang?: string,
  ): Promise<MediaSummaryResponseDto[]> {
    return (await this.searchPage(query, type, page, lang)).items;
  }

  /**
   * One page of results, with whether TMDB has more. The anime filter keeps
   * the Japanese animations of both endpoints (films stay MOVIE), the series
   * filter the rest: a page can come back empty while the next one is not.
   */
  async searchPage(
    query: string,
    type?: MediaType,
    page = 1,
    lang?: string,
  ): Promise<{ items: MediaSummaryResponseDto[]; hasMore: boolean }> {
    const wantMovies = type !== MediaType.SERIES;
    const wantSeries = type !== MediaType.MOVIE;
    // Adult movies are fetched too (flagged via `adult`) — the caller
    // (MediaCatalogController) strips them per-account with the age gate.
    const params = {
      query,
      page: String(page),
      include_adult: "true",
      language: regionalLocale(lang),
    };

    const [movies, series] = await Promise.all([
      wantMovies
        ? this.get<{ results: TmdbMovieResult[] }>("/search/movie", params)
        : Promise.resolve({ results: [] }),
      wantSeries
        ? this.get<{ results: TmdbTvResult[] }>("/search/tv", params)
        : Promise.resolve({ results: [] }),
    ]);

    const keepMovie = (m: TmdbMovieResult) =>
      type !== MediaType.ANIME || isTmdbAnime(m);
    const keepSeries = (s: TmdbTvResult) =>
      type === undefined || isTmdbAnime(s) === (type === MediaType.ANIME);

    return {
      items: [
        ...movies.results.filter(keepMovie).map((m) => toMovieSummary(m)),
        ...series.results.filter(keepSeries).map((s) => toTvSummary(s)),
      ],
      hasMore: movies.results.length > 0 || series.results.length > 0,
    };
  }

  /** People whose name matches, in TMDB's order; adult performers left out. */
  async searchPeople(query: string, lang?: string): Promise<TmdbPersonMatch[]> {
    const data = await this.get<{ results: TmdbPersonSearchResult[] }>(
      "/search/person",
      { query, include_adult: "false", language: regionalLocale(lang) },
    );
    return data.results.map(toPersonMatch);
  }

  /**
   * Production companies whose name matches. TMDB doesn't rank them by how
   * known they are: "warner" lists "ware\ner" before Warner Bros.
   */
  async searchCompanies(query: string): Promise<TmdbCompanyMatch[]> {
    const data = await this.get<{ results: TmdbCompanySearchResult[] }>(
      "/search/company",
      { query },
    );
    return data.results.map(toCompanyMatch);
  }

  async getDetails(
    sourceId: string,
    type: MediaType,
    lang?: string,
  ): Promise<ProviderMediaDetails> {
    // A `sourceId` like "1/../account" would reach another TMDB endpoint
    // with our token, as the saga and person lookups already guard against.
    assertTmdbId(sourceId, ErrorCode.CatalogItemNotFound);
    return type === MediaType.MOVIE
      ? this.getMovieDetails(sourceId, lang)
      : this.getTvDetails(sourceId, lang);
  }

  /**
   * Resolve a TheTVDB series id to its TMDB series summary (title, year,
   * poster). Used by the TV Time import, whose shows are identified by TVDB
   * ids. Returns null when TMDB knows no series for that external id.
   */
  async findSeriesSummaryByTvdbId(
    tvdbId: string,
  ): Promise<MediaSummaryResponseDto | null> {
    // From an uploaded export, like the IMDb ids below.
    if (!/^\d+$/.test(tvdbId)) return null;
    const found = await this.get<TmdbFindResult>(`/find/${tvdbId}`, {
      external_source: "tvdb_id",
    });
    const tv = found.tv_results?.[0];
    return tv ? toTvSummary(tv) : null;
  }

  /**
   * Resolve a TMDB movie id straight to its summary (title, year, poster) —
   * one cheap call, no `append_to_response`. Used by importers that already
   * carry a TMDB id (Trakt) instead of TV Time's TVDB-only reconciliation.
   * Throws {@link NotFoundException} (via `get`) when TMDB has no such id.
   */
  async getMovieSummaryByTmdbId(
    tmdbId: string,
  ): Promise<MediaSummaryResponseDto> {
    const movie = await this.get<TmdbMovieResult>(`/movie/${tmdbId}`, {});
    return toMovieSummary(movie);
  }

  /** Series counterpart of {@link getMovieSummaryByTmdbId}. */
  async getSeriesSummaryByTmdbId(
    tmdbId: string,
  ): Promise<MediaSummaryResponseDto> {
    const tv = await this.get<TmdbTvResult>(`/tv/${tmdbId}`, {});
    return toTvSummary(tv);
  }

  /** IMDb counterpart of {@link findSeriesSummaryByTvdbId}, for movies. */
  async findMovieSummaryByImdbId(
    imdbId: string,
  ): Promise<MediaSummaryResponseDto | null> {
    return (await this.findByImdbId(imdbId)).movie;
  }

  /** IMDb counterpart of {@link findSeriesSummaryByTvdbId}. */
  async findSeriesSummaryByImdbId(
    imdbId: string,
  ): Promise<MediaSummaryResponseDto | null> {
    return (await this.findByImdbId(imdbId)).series;
  }

  /**
   * Everything TMDB files under an IMDb id, in one call: a film, a series, or
   * an episode with the series it belongs to and its position. An IMDb export
   * types its rows, but TMDB does not always agree (a TV special can be an
   * episode there), so the caller routes on what actually came back.
   */
  async findByImdbId(imdbId: string): Promise<{
    movie: MediaSummaryResponseDto | null;
    series: MediaSummaryResponseDto | null;
    episode: { seriesTmdbId: string; season: number; episode: number } | null;
  }> {
    // The id comes from an uploaded file: anything else could reach another
    // TMDB endpoint with our token.
    if (!/^tt\d+$/.test(imdbId)) {
      return { movie: null, series: null, episode: null };
    }

    const found = await this.get<TmdbFindResult>(`/find/${imdbId}`, {
      external_source: "imdb_id",
    });
    const movie = found.movie_results?.[0];
    const series = found.tv_results?.[0];
    const episode = found.tv_episode_results?.[0];

    return {
      movie: movie ? toMovieSummary(movie) : null,
      series: series ? toTvSummary(series) : null,
      episode: episode
        ? {
            seriesTmdbId: String(episode.show_id),
            season: episode.season_number,
            episode: episode.episode_number,
          }
        : null,
    };
  }

  /** The collection a film belongs to, in release order. Null when none. */
  async getSaga(
    sourceId: string,
    lang?: string,
  ): Promise<MediaSagaResponseDto | null> {
    // The id comes straight from the page's URL: anything but digits could
    // reach another TMDB endpoint with our token.
    if (!/^\d+$/.test(sourceId)) return null;
    const language = regionalLocale(lang);
    const movie = await this.get<TmdbMovieDetails>(`/movie/${sourceId}`, {
      language,
    });
    const collectionId = movie.belongs_to_collection?.id;
    if (!collectionId) return null;

    return this.getCollection(String(collectionId), lang);
  }

  /** A collection's films in release order. Null under two films. */
  async getCollection(
    collectionId: string,
    lang?: string,
  ): Promise<MediaSagaResponseDto | null> {
    if (!/^\d+$/.test(collectionId)) return null;
    const collection = await this.get<TmdbCollection>(
      `/collection/${collectionId}`,
      { language: regionalLocale(lang) },
    );
    const today = utcDateKey(new Date());
    const members = (collection.parts ?? [])
      .map((part) => toMovieSagaMember(part, today))
      .sort(byRelease);
    if (members.length < 2) return null;

    return { key: `TMDB:${collection.id}`, title: collection.name, members };
  }

  private async getMovieDetails(
    sourceId: string,
    lang?: string,
  ): Promise<ProviderMediaDetails> {
    const movie = await this.get<TmdbMovieDetails>(`/movie/${sourceId}`, {
      append_to_response: "external_ids,release_dates,watch/providers",
      language: regionalLocale(lang),
    });

    return toMovieDetails(movie);
  }

  private async getTvDetails(
    sourceId: string,
    lang?: string,
  ): Promise<ProviderMediaDetails> {
    const tv = await this.get<TmdbTvDetails>(`/tv/${sourceId}`, {
      append_to_response: "external_ids,watch/providers",
      language: regionalLocale(lang),
    });

    // Episode lists live on per-season endpoints. Same language as the show
    // itself, so a translation fetch also brings episode titles/synopses.
    // A few at a time: a long soap has dozens of seasons, all against one
    // rate limit. A season that can't be read is left out rather than
    // failing the whole show; `allSeasonsRead` says so, and the one already
    // stored keeps its episodes until the next refresh.
    const fetched = await mapWithConcurrency(
      tv.seasons ?? [],
      SEASON_FETCH_CONCURRENCY,
      async (season): Promise<ProviderSeason | Error> => {
        try {
          const detail = await this.get<TmdbSeasonDetails>(
            `/tv/${sourceId}/season/${season.season_number}`,
            { language: regionalLocale(lang) },
          );
          return toTvSeason(season, detail);
        } catch (err) {
          return err instanceof Error ? err : new Error(String(err));
        }
      },
    );
    const seasons = fetched.filter(
      (season): season is ProviderSeason => !(season instanceof Error),
    );
    const failed = fetched.length - seasons.length;

    if (failed > 0) {
      if (seasons.length === 0) throw fetched[0];
      this.logger.warn(
        `TMDB series ${sourceId}: ${failed} of ${fetched.length} seasons unreadable, left out`,
      );
    }

    return { ...toTvDetails(tv, seasons), allSeasonsRead: failed === 0 };
  }

  /**
   * One episode's stills and videos, live (one call per episode, so only
   * when its side panel opens). Images are requested in every language:
   * stills carry no text, and a language filter drops most of them.
   */
  getEpisodeMedia(
    sourceId: string,
    seasonNumber: number,
    episodeNumber: number,
    lang?: string,
  ): Promise<EpisodeMediaResponseDto> {
    return this.cachedGallery(
      `episode:${sourceId}:${seasonNumber}:${episodeNumber}:${lang ?? ""}`,
      async () =>
        toEpisodeMedia(
          await this.get<TmdbEpisodeMedia>(
            `/tv/${sourceId}/season/${seasonNumber}/episode/${episodeNumber}`,
            {
              append_to_response: "images,videos",
              include_image_language: "null",
              include_video_language: `${lang ?? "en"},en,null`,
              language: regionalLocale(lang),
            },
          ),
        ),
    );
  }

  /**
   * A season's posters, live, for its lightbox. Posters carry their title,
   * so the viewer's language comes first, then English and textless ones.
   */
  getSeasonImages(
    sourceId: string,
    seasonNumber: number,
    lang?: string,
  ): Promise<SeasonImagesResponseDto> {
    return this.cachedGallery(
      `season:${sourceId}:${seasonNumber}:${lang ?? ""}`,
      async () =>
        toSeasonImages(
          await this.get<TmdbSeasonImages>(
            `/tv/${sourceId}/season/${seasonNumber}/images`,
            { include_image_language: `${lang ?? "en"},en,null` },
          ),
        ),
    );
  }

  private async cachedGallery<
    T extends EpisodeMediaResponseDto | SeasonImagesResponseDto,
  >(key: string, fetch: () => Promise<T>): Promise<T> {
    const cached = this.galleries.get(key);

    if (cached && Date.now() - cached.fetchedAt < GALLERY_TTL_MS) {
      return cached.media as T;
    }

    const media = await fetch();
    // Oldest entry out first (a Map iterates in insertion order).
    this.galleries.delete(key);
    this.galleries.set(key, { fetchedAt: Date.now(), media });

    if (this.galleries.size > GALLERY_CACHE_SIZE) {
      this.galleries.delete(this.galleries.keys().next().value!);
    }

    return media;
  }

  /** Live extras (where to watch, cast, similar) in a single append call. */
  async getExtras(
    sourceId: string,
    type: MediaType,
    lang: string | undefined,
    watchRegion: string,
  ): Promise<MediaExtrasResponseDto> {
    assertTmdbId(sourceId, ErrorCode.CatalogItemNotFound);
    const path = type === MediaType.MOVIE ? "movie" : "tv";
    // Movie and TV certifications live under different append keys.
    const certificationAppend =
      type === MediaType.MOVIE ? "release_dates" : "content_ratings";
    const data = await this.get<TmdbExtras>(`/${path}/${sourceId}`, {
      append_to_response: `credits,recommendations,watch/providers,external_ids,images,videos,${certificationAppend}`,
      // TMDB's /images endpoint defaults to the request's language, filtering
      // out most backdrops; an empty language keeps the full (unfiltered) set.
      include_image_language: "null",
      language: regionalLocale(lang),
    });

    // IMDb / Rotten Tomatoes / Metacritic from OMDb (via the IMDb id).
    const omdbRatings = await this.omdb.getRatings(
      data.external_ids?.imdb_id ?? null,
    );

    return toExtras(type, sourceId, data, omdbRatings, watchRegion);
  }

  /** Live detail of a TMDB person for the cast modal. */
  async getPerson(id: string): Promise<CastDetailResponseDto> {
    assertTmdbId(id, ErrorCode.CatalogPersonNotFound);
    const p = await this.get<TmdbPersonDetails>(`/person/${id}`, {
      append_to_response: "combined_credits,external_ids",
    });

    return toCastDetail(p);
  }

  /**
   * A person's page: identity and every film and series credit, titles and
   * biography in `lang`. TMDB doesn't fall back to English for a missing
   * translated biography, so a second, lighter call fetches it then.
   */
  async getPersonPage(
    id: string,
    lang?: string,
  ): Promise<PersonPageResponseDto> {
    // The id comes straight from the page's URL: anything but digits could
    // reach another TMDB endpoint with our token.
    if (!/^\d+$/.test(id)) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogPersonNotFound,
        undefined,
        `Not a TMDB person id: ${id}`,
      );
    }

    const language = regionalLocale(lang);
    const [person, shortFilmIds] = await Promise.all([
      this.get<TmdbPersonDetails>(`/person/${id}`, {
        append_to_response: "combined_credits,external_ids",
        language,
      }),
      this.shortFilmIds(id),
    ]);

    if (!person.biography?.trim() && !language.startsWith("en")) {
      const english = await this.get<TmdbPersonDetails>(`/person/${id}`, {
        language: "en-US",
      }).catch(() => null);
      person.biography = english?.biography ?? null;
    }

    return toPersonPage(person, utcDateKey(new Date()), shortFilmIds);
  }

  /**
   * The person's films of 40 minutes or less. Their credits carry no
   * runtime, and Discover filters on it across all their films at once,
   * where reading each film would cost one call per credit.
   */
  private async shortFilmIds(personId: string): Promise<Set<string>> {
    type Page = { results: { id: number }[]; total_pages: number };
    const page = (n: number) =>
      this.get<Page>("/discover/movie", {
        with_people: personId,
        "with_runtime.gte": "1",
        "with_runtime.lte": String(SHORT_FILM_MAX_MINUTES),
        include_adult: "true",
        page: String(n),
      });

    const first = await page(1);
    const lastPage = Math.min(first.total_pages, SHORT_FILM_MAX_PAGES);
    const rest = await Promise.all(
      Array.from({ length: lastPage - 1 }, (_, i) => page(i + 2)),
    );
    return new Set(
      [first, ...rest].flatMap((p) => p.results.map((m) => String(m.id))),
    );
  }

  /** A production company's or a network's identity, with how many titles each type has. */
  async getStudioPage(
    kind: StudioKind,
    id: string,
    lang?: string,
  ): Promise<StudioPageResponseDto> {
    assertTmdbId(id);
    const language = regionalLocale(lang);
    const [studio, movies, series] = await Promise.all([
      this.get<TmdbStudio>(
        `/${kind === StudioKind.COMPANY ? "company" : "network"}/${id}`,
        {},
      ),
      kind === StudioKind.COMPANY
        ? this.discoverStudio(kind, id, MediaType.MOVIE, "known", 1, language)
        : null,
      this.discoverStudio(kind, id, MediaType.SERIES, "known", 1, language),
    ]);
    const today = utcDateKey(new Date());
    const main =
      (movies?.total_results ?? 0) >= series.total_results
        ? { page: movies, type: MediaType.MOVIE }
        : { page: series, type: MediaType.SERIES };

    return toStudioPage(
      kind,
      studio,
      {
        movies: movies?.total_results ?? 0,
        series: series.total_results,
      },
      (main.page?.results ?? [])
        .slice(0, STUDIO_KNOWN_FOR)
        .map((r) => toStudioWork(r, main.type, today)),
    );
  }

  /** One page of a studio's films or series, 20 at a time as Discover serves them. */
  async getStudioWorks(
    kind: StudioKind,
    id: string,
    type: MediaType,
    order: StudioWorkOrder,
    page: number,
    lang?: string,
  ): Promise<PagedResult<CreatorWorkResponseDto>> {
    assertTmdbId(id);

    // A network airs series only.
    if (kind === StudioKind.NETWORK && type === MediaType.MOVIE) {
      return { items: [], hasMore: false, total: 0 };
    }

    const data = await this.discoverStudio(
      kind,
      id,
      type,
      order,
      Math.min(page, DISCOVER_MAX_PAGE),
      regionalLocale(lang),
    );
    const today = utcDateKey(new Date());
    return {
      items: data.results.map((r) => toStudioWork(r, type, today)),
      hasMore: data.page < Math.min(data.total_pages, DISCOVER_MAX_PAGE),
      total: data.total_results,
    };
  }

  private discoverStudio(
    kind: StudioKind,
    id: string,
    type: MediaType,
    order: StudioWorkOrder,
    page: number,
    language: string,
  ) {
    const media = type === MediaType.MOVIE ? "movie" : "tv";
    return this.get<TmdbDiscoverPage<TmdbMovieResult & TmdbTvResult>>(
      `/discover/${media}`,
      {
        [kind === StudioKind.COMPANY ? "with_companies" : "with_networks"]: id,
        sort_by: STUDIO_SORT[order][media],
        include_adult: "false",
        page: String(page),
        language,
      },
    );
  }

  /**
   * Series whose first episode airs from yesterday (the viewer's day may
   * still be UTC's previous one) to eight weeks out, soonest first. The list
   * is the same for everyone reading a language, so it is shared and cached.
   */
  async listPremieres(
    lang?: string,
    now = new Date(),
  ): Promise<PremiereResponseDto[]> {
    const language = regionalLocale(lang);
    const from = utcDateKey(new Date(now.getTime() - DAY_MS));
    const key = `${language}|${from}`;
    const cached = this.premieres.get(key);

    if (cached && now.getTime() - cached.fetchedAt < PREMIERE_TTL_MS) {
      return cached.items;
    }

    const to = utcDateKey(new Date(now.getTime() + PREMIERE_DAYS * DAY_MS));
    const perNetwork = await Promise.all(
      PREMIERE_NETWORKS.map((network) =>
        this.discoverPremieres(network, from, to, language),
      ),
    );
    // A series on two listed networks keeps the first one of the list,
    // which puts the worldwide streamers ahead of their partners.
    const seen = new Set<string>();
    const items = perNetwork
      .flat()
      .filter((p) => !seen.has(p.sourceId) && seen.add(p.sourceId))
      .sort(
        (a, b) =>
          a.firstAirDate.localeCompare(b.firstAirDate) ||
          b.popularity - a.popularity,
      );

    // Yesterday's lists are stale for good: drop them rather than let the
    // map grow by one key per day and language.
    for (const [k, entry] of this.premieres) {
      if (now.getTime() - entry.fetchedAt >= PREMIERE_TTL_MS) {
        this.premieres.delete(k);
      }
    }

    this.premieres.set(key, { fetchedAt: now.getTime(), items });
    return items;
  }

  private async discoverPremieres(
    network: PremiereNetwork,
    from: string,
    to: string,
    language: string,
  ): Promise<PremiereResponseDto[]> {
    const premieres: PremiereResponseDto[] = [];

    for (let page = 1; page <= PREMIERE_MAX_PAGES; page++) {
      const data = await this.get<TmdbDiscoverPage<TmdbPremiereResult>>(
        "/discover/tv",
        {
          with_networks: String(network.id),
          "first_air_date.gte": from,
          "first_air_date.lte": to,
          // Scripted and miniseries: no talk, news nor reality shows.
          with_type: "2|4",
          sort_by: "first_air_date.asc",
          include_adult: "false",
          include_null_first_air_dates: "false",
          language,
          page: String(page),
        },
      );

      for (const result of data.results) {
        const premiere = toPremiere(result, network);
        if (premiere) premieres.push(premiere);
      }

      if (page >= data.total_pages) break;
    }

    return premieres;
  }

  /**
   * One page of what a service includes in its subscription in a region:
   * titles released over the last {@link DISCOVER_RECENT_DAYS} days, or the
   * older catalogue. TMDB doesn't date a title's arrival on a service, so
   * "recent" means released recently; for series, a new series, since a new
   * season would bring back every long-running show still airing.
   */
  async discoverOnService(
    kind: "movie" | "tv",
    providerId: number,
    region: string,
    window: "recent" | "older",
    page: number,
    lang?: string,
    now = new Date(),
  ): Promise<DiscoverPage> {
    const language = regionalLocale(lang);
    const cutoff = utcDateKey(
      new Date(now.getTime() - DISCOVER_RECENT_DAYS * DAY_MS),
    );
    const today = utcDateKey(now);
    const dateField =
      kind === "movie" ? "primary_release_date" : "first_air_date";
    const key = `service|${kind}|${providerId}|${region}|${window}|${language}|${today}|${page}`;

    return this.cachedDiscover(key, now, async () => {
      const data = await this.get<
        TmdbDiscoverPage<TmdbMovieResult | TmdbTvResult>
      >(`/discover/${kind}`, {
        watch_region: region,
        with_watch_providers: String(providerId),
        with_watch_monetization_types: SUBSCRIPTION_OFFERS,
        ...(window === "recent"
          ? { [`${dateField}.gte`]: cutoff, [`${dateField}.lte`]: today }
          : // The older catalogue sorted by popularity is led by obscure
            // titles a few votes push up: ask for a known one.
            { [`${dateField}.lte`]: cutoff, "vote_count.gte": "50" }),
        // Scripted and miniseries, as for the premieres; TMDB still files
        // wrestling or a children's show as scripted, hence the genres.
        ...(kind === "tv"
          ? { with_type: "2|4", without_genres: NON_FICTION_TV_GENRES }
          : {}),
        sort_by: "popularity.desc",
        include_adult: "false",
        language,
        page: String(page),
      });
      return {
        items: data.results.map((r) =>
          ranked(
            kind === "movie"
              ? toMovieSummary(r as TmdbMovieResult)
              : toTvSummary(r as TmdbTvResult),
            r.popularity,
          ),
        ),
        hasMore: page < data.total_pages,
      };
    });
  }

  /** Films in cinemas in a region this week. */
  async nowPlaying(
    region: string,
    page: number,
    lang?: string,
    now = new Date(),
  ): Promise<DiscoverPage> {
    const language = regionalLocale(lang);
    const key = `cinema|${region}|${language}|${page}`;

    return this.cachedDiscover(key, now, async () => {
      const data = await this.get<TmdbDiscoverPage<TmdbMovieResult>>(
        "/movie/now_playing",
        { region, language, page: String(page) },
      );
      return {
        items: data.results.map((r) => ranked(toMovieSummary(r), r.popularity)),
        hasMore: page < data.total_pages,
      };
    });
  }

  /**
   * The best-known titles of all time, by number of votes: what a newcomer
   * has most likely seen, for the starter deck (UX-09). Series leave out
   * anime, which have their own pile so they don't drown in it or vanish.
   */
  async mostVotedPage(
    kind: "movie" | "series" | "anime",
    page: number,
    lang?: string,
    now = new Date(),
  ): Promise<DiscoverPage> {
    const language = regionalLocale(lang);
    const key = `most-voted|${kind}|${language}|${page}`;

    return this.cachedDiscover(key, now, async () => {
      const data = await this.get<
        TmdbDiscoverPage<TmdbMovieResult | TmdbTvResult>
      >(`/discover/${kind === "movie" ? "movie" : "tv"}`, {
        ...(kind === "anime"
          ? {
              with_genres: String(TMDB_ANIMATION_GENRE_ID),
              with_original_language: "ja",
            }
          : {}),
        ...(kind === "series"
          ? { with_type: "2|4", without_genres: NON_FICTION_TV_GENRES }
          : {}),
        sort_by: "vote_count.desc",
        include_adult: "false",
        language,
        page: String(page),
      });
      const items = data.results.map((r) =>
        ranked(
          kind === "movie"
            ? toMovieSummary(r as TmdbMovieResult)
            : toTvSummary(r as TmdbTvResult),
          r.popularity,
        ),
      );
      return {
        items:
          kind === "series"
            ? items.filter((item) => item.type === MediaType.SERIES)
            : items.filter((item) => !item.isAdult),
        hasMore: page < data.total_pages,
      };
    });
  }

  /** This week's trending films and series, people and adult titles left out. */
  async trendingPage(
    page: number,
    lang?: string,
    now = new Date(),
  ): Promise<DiscoverPage> {
    const language = regionalLocale(lang);
    const key = `trending|${language}|${page}`;

    return this.cachedDiscover(key, now, async () => {
      const data = await this.get<
        TmdbDiscoverPage<
          (TmdbMovieResult | TmdbTvResult) & { media_type?: string }
        >
      >("/trending/all/week", { language, page: String(page) });
      return {
        items: data.results.flatMap((r) => {
          if (r.media_type === "movie" && !(r as TmdbMovieResult).adult) {
            return [ranked(toMovieSummary(r as TmdbMovieResult), r.popularity)];
          }

          if (r.media_type === "tv") {
            return [ranked(toTvSummary(r as TmdbTvResult), r.popularity)];
          }

          return [];
        }),
        hasMore: page < data.total_pages,
      };
    });
  }

  private async cachedDiscover(
    key: string,
    now: Date,
    load: () => Promise<DiscoverPage>,
  ): Promise<DiscoverPage> {
    const cached = this.discoverPages.get(key);

    if (cached && now.getTime() - cached.fetchedAt < DISCOVER_TTL_MS) {
      return cached.page;
    }

    const page = await load();

    // Oldest first: a Map iterates in insertion order.
    if (this.discoverPages.size >= DISCOVER_CACHE_SIZE) {
      const oldest = this.discoverPages.keys().next().value;
      if (oldest !== undefined) this.discoverPages.delete(oldest);
    }

    this.discoverPages.delete(key);
    this.discoverPages.set(key, { fetchedAt: now.getTime(), page });
    return page;
  }

  /** This week's trending films and series, adult titles left out. */
  async trendingPosters(): Promise<string[]> {
    const pages = await Promise.all(
      ["1", "2"].map((page) =>
        this.get<{
          results: {
            media_type?: string;
            adult?: boolean;
            poster_path?: string | null;
          }[];
        }>("/trending/all/week", { page }),
      ),
    );
    return pages
      .flatMap((data) => data.results)
      .flatMap((r) =>
        (r.media_type === "movie" || r.media_type === "tv") &&
        !r.adult &&
        r.poster_path
          ? [tmdbPosterUrl(r.poster_path)]
          : [],
      );
  }

  private async get<T>(
    path: string,
    params: Record<string, string>,
  ): Promise<T> {
    const url = new URL(`${TMDB_API_URL}${path}`);

    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    return this.client.fetchJson<T>(
      url,
      {
        headers: {
          Authorization: `Bearer ${this.configService.getOrThrow<string>("TMDB_API_TOKEN")}`,
          Accept: "application/json",
        },
      },
      { notFoundMessage: "Media not found on TMDB" },
    );
  }
}

function ranked(
  summary: MediaSummaryResponseDto,
  popularity: number | undefined,
): RankedSummary {
  return { ...summary, popularity: popularity ?? 0 };
}

// Oldest first; a film with no date yet is an announcement and goes last.
function byRelease(
  a: { releaseDate: string | null },
  b: { releaseDate: string | null },
): number {
  if (a.releaseDate === b.releaseDate) return 0;
  if (!a.releaseDate) return 1;
  if (!b.releaseDate) return -1;
  return a.releaseDate < b.releaseDate ? -1 : 1;
}

/** An id from a page's URL, interpolated into a TMDB path: digits only. */
function assertTmdbId(
  id: string,
  code: ErrorCode = ErrorCode.CatalogStudioNotFound,
): void {
  if (!/^\d+$/.test(id)) {
    throw new AppException(
      HttpStatus.NOT_FOUND,
      code,
      undefined,
      `Not a TMDB id: ${id}`,
    );
  }
}
