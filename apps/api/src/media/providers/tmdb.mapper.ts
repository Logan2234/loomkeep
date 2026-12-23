import { CreatorSource } from "@loomkeep/shared/contracts";
import { CatalogSource, MediaSource, MediaType } from "@loomkeep/shared/enums";
import type { CreatorRefResponseDto } from "../dto/creator-ref-response.dto";
import type { EpisodeMediaResponseDto } from "../dto/episode-media-response.dto";
import type { MediaExtrasResponseDto } from "../dto/media-extras-response.dto";
import type { SagaMemberResponseDto } from "../dto/media-saga-response.dto";
import type { MediaSummaryResponseDto } from "../dto/media-summary-response.dto";
import type { PremiereResponseDto } from "../dto/premiere-response.dto";
import type { RatingResponseDto } from "../dto/rating-response.dto";
import type { SeasonImagesResponseDto } from "../dto/season-images-response.dto";
import type { WatchProviderResponseDto } from "../dto/watch-provider-response.dto";
import type {
  ProviderExternalId,
  ProviderMediaDetails,
  ProviderSeason,
  ProviderStreamingOffer,
} from "./provider.types";

// TMDB's terms forbid using its API as an image host — never download/cache
// these and serve them from Loomkeep's own infra. URLs are only ever handed
// to the client, which loads them straight from image.tmdb.org.
const IMG = "https://image.tmdb.org/t/p";
export const IMAGE_SIZE = {
  poster: "w500",
  backdrop: "w1280",
  still: "w300",
  stillLarge: "w780",
  posterLarge: "w780",
  profile: "w185",
  profileLarge: "h632",
  logo: "w92",
  logoLarge: "w300",
} as const;

export function tmdbImage(
  path: string,
  size: (typeof IMAGE_SIZE)[keyof typeof IMAGE_SIZE],
): string {
  return `${IMG}/${size}${path}`;
}

export function tmdbPosterUrl(path: string): string {
  return tmdbImage(path, IMAGE_SIZE.poster);
}

export interface TmdbMovieResult {
  id: number;
  title: string;
  original_title?: string;
  release_date?: string;
  poster_path?: string | null;
  adult?: boolean;
  genre_ids?: number[];
  original_language?: string;
  popularity?: number;
}

export interface TmdbTvResult {
  id: number;
  name: string;
  original_name?: string;
  first_air_date?: string;
  poster_path?: string | null;
  // Search and /find results carry genre ids, details carry genre objects.
  genre_ids?: number[];
  genres?: { id?: number; name: string }[];
  original_language?: string;
  origin_country?: string[];
  popularity?: number;
}

interface TmdbExternalIds {
  imdb_id?: string | null;
  tvdb_id?: number | null;
}

export interface TmdbMovieDetails extends TmdbMovieResult {
  overview?: string | null;
  backdrop_path?: string | null;
  genres?: { name: string }[];
  status?: string | null;
  runtime?: number | null;
  external_ids?: TmdbExternalIds;
  release_dates?: { results?: TmdbReleaseDatesResult[] };
  belongs_to_collection?: { id: number } | null;
  origin_country?: string[];
  production_countries?: { iso_3166_1: string }[];
  "watch/providers"?: TmdbWatchProviders;
}

export interface TmdbCollection {
  id: number;
  name: string;
  parts?: TmdbMovieResult[];
}

export interface TmdbTvDetails extends TmdbTvResult {
  overview?: string | null;
  backdrop_path?: string | null;
  status?: string | null;
  // TMDB reports per-episode runtimes as an array (usually one value).
  episode_run_time?: number[];
  external_ids?: TmdbExternalIds;
  seasons?: { season_number: number; name?: string | null }[];
  production_countries?: { iso_3166_1: string }[];
  "watch/providers"?: TmdbWatchProviders;
}

interface TmdbCrewMember {
  id: number;
  name: string;
  job?: string;
}

interface TmdbVideo {
  site: string; // "YouTube" | "Vimeo" | …
  type: string; // "Trailer" | "Teaser" | "Clip" | …
  key: string; // YouTube video id.
  official?: boolean;
}

interface TmdbReleaseDate {
  certification?: string;
  release_date?: string;
  type?: number;
}

interface TmdbReleaseDatesResult {
  iso_3166_1: string;
  release_dates: TmdbReleaseDate[];
}

interface TmdbContentRatingsResult {
  iso_3166_1: string;
  rating: string;
}

export interface TmdbSeasonDetails {
  name?: string | null;
  overview?: string | null;
  poster_path?: string | null;
  air_date?: string | null;
  vote_average?: number | null;
  episodes?: {
    episode_number: number;
    name?: string | null;
    air_date?: string | null;
    runtime?: number | null;
    overview?: string | null;
    still_path?: string | null;
    vote_average?: number | null;
    vote_count?: number | null;
    episode_type?: string | null;
  }[];
}

/** `/tv/{id}/season/{s}/images`. */
export interface TmdbSeasonImages {
  posters?: { file_path: string }[];
}

/** `/tv/{id}/season/{s}/episode/{e}` with `images,videos` appended. */
export interface TmdbEpisodeMedia {
  still_path?: string | null;
  images?: { stills?: { file_path: string }[] };
  videos?: { results?: TmdbVideo[] };
}

export interface TmdbWatchProvider {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
  /** Only on /watch/providers/{movie,tv}: rank per region, lowest first. */
  display_priorities?: Record<string, number>;
  display_priority?: number;
}

type TmdbWatchProviders = { results?: Record<string, TmdbWatchRegion> };

interface TmdbWatchRegion {
  link?: string;
  flatrate?: TmdbWatchProvider[];
  free?: TmdbWatchProvider[];
  ads?: TmdbWatchProvider[];
  rent?: TmdbWatchProvider[];
  buy?: TmdbWatchProvider[];
}

export interface TmdbExtras {
  tagline?: string | null;
  vote_average?: number;
  vote_count?: number;
  // TV only — the show's own creator(s)/showrunner(s), a base field (no
  // append_to_response needed) with no per-movie equivalent.
  created_by?: { id: number; name: string }[];
  production_companies?: { id: number; name: string }[];
  // TV only.
  networks?: { id: number; name: string }[];
  credits?: {
    cast?: {
      id: number;
      name: string;
      character?: string;
      profile_path?: string | null;
    }[];
    crew?: TmdbCrewMember[];
  };
  videos?: { results?: TmdbVideo[] };
  // Movie only (append_to_response=release_dates).
  release_dates?: { results?: TmdbReleaseDatesResult[] };
  // TV only (append_to_response=content_ratings).
  content_ratings?: { results?: TmdbContentRatingsResult[] };
  recommendations?: { results?: (TmdbMovieResult | TmdbTvResult)[] };
  "watch/providers"?: TmdbWatchProviders;
  external_ids?: { imdb_id?: string | null };
  images?: { backdrops?: { file_path: string }[] };
}

// Capped so the lightbox gallery stays a quick browse, not an endless scroll.
const MAX_GALLERY_IMAGES = 12;

export interface TmdbFindResult {
  // `/find` returns full objects, so an external-id lookup already carries the
  // metadata needed to display the match — no extra details call.
  tv_results?: TmdbTvResult[];
  movie_results?: TmdbMovieResult[];
  /** Populated when the external id is an episode's (IMDb rates episodes). */
  tv_episode_results?: {
    show_id: number;
    season_number: number;
    episode_number: number;
  }[];
}

export function toMovieSummary(
  movie: TmdbMovieResult,
): MediaSummaryResponseDto {
  return {
    source: CatalogSource.TMDB,
    sourceId: String(movie.id),
    type: MediaType.MOVIE,
    title: movie.title,
    originalTitle: movie.original_title ?? null,
    year: movie.release_date ? Number(movie.release_date.slice(0, 4)) : null,
    coverUrl: movie.poster_path
      ? tmdbImage(movie.poster_path, IMAGE_SIZE.poster)
      : null,
    isAdult: movie.adult ?? false,
  };
}

/** A film of a collection; one not out yet, or with no date at all, is upcoming. */
export function toMovieSagaMember(
  movie: TmdbMovieResult,
  today: string,
): SagaMemberResponseDto {
  const releaseDate = movie.release_date || null;
  return {
    ...toMovieSummary(movie),
    releaseDate,
    upcoming: !releaseDate || releaseDate > today,
    status: null,
  };
}

export const TMDB_ANIMATION_GENRE_ID = 16;

/**
 * TMDB has no notion of anime: a Japanese animation is one, the rule Trakt
 * also applies. A show TMDB later reclassifies changes type on its next
 * refresh (MediaItemService.upsertFromSource).
 */
export function isTmdbAnime(work: {
  genre_ids?: number[];
  genres?: { id?: number }[];
  original_language?: string;
  origin_country?: string[];
}): boolean {
  const genreIds = work.genre_ids ?? work.genres?.map((g) => g.id) ?? [];
  return (
    genreIds.includes(TMDB_ANIMATION_GENRE_ID) &&
    (work.original_language === "ja" ||
      (work.origin_country ?? []).includes("JP"))
  );
}

export function toTvSummary(tv: TmdbTvResult): MediaSummaryResponseDto {
  return {
    source: CatalogSource.TMDB,
    sourceId: String(tv.id),
    type: isTmdbAnime(tv) ? MediaType.ANIME : MediaType.SERIES,
    title: tv.name,
    originalTitle: tv.original_name ?? null,
    year: tv.first_air_date ? Number(tv.first_air_date.slice(0, 4)) : null,
    coverUrl: tv.poster_path
      ? tmdbImage(tv.poster_path, IMAGE_SIZE.poster)
      : null,
    // TMDB's TV catalogue carries no `adult` flag (its pornographic
    // catalogue is movies-only).
    isAdult: false,
  };
}

function toExternalIds(
  tmdbId: string,
  ids?: TmdbExternalIds,
): ProviderExternalId[] {
  const externalIds: ProviderExternalId[] = [
    { source: MediaSource.TMDB, externalId: tmdbId },
  ];

  if (ids?.imdb_id) {
    externalIds.push({ source: MediaSource.IMDB, externalId: ids.imdb_id });
  }

  if (ids?.tvdb_id) {
    externalIds.push({
      source: MediaSource.TVDB,
      externalId: String(ids.tvdb_id),
    });
  }

  return externalIds;
}

export function toMovieDetails(movie: TmdbMovieDetails): ProviderMediaDetails {
  return {
    summary: toMovieSummary(movie),
    overview: movie.overview ?? null,
    backdropUrl: movie.backdrop_path
      ? tmdbImage(movie.backdrop_path, IMAGE_SIZE.backdrop)
      : null,
    genres: movie.genres?.map((g) => g.name) ?? [],
    status: movie.status ?? null,
    releaseDate: movie.release_date || null,
    movieReleaseDates: (movie.release_dates?.results ?? []).flatMap((country) =>
      country.release_dates.flatMap((release) =>
        release.release_date && release.type
          ? [
              {
                country: country.iso_3166_1,
                date: release.release_date.slice(0, 10),
                type: release.type,
              },
            ]
          : [],
      ),
    ),
    runtimeMin: movie.runtime ?? null,
    originCountries: originCountries(movie),
    externalIds: toExternalIds(String(movie.id), movie.external_ids),
    seasons: [],
    streamingOffers: toStreamingOffers(movie["watch/providers"]),
  };
}

export function toTvDetails(
  tv: TmdbTvDetails,
  seasons: ProviderSeason[],
): ProviderMediaDetails {
  return {
    summary: toTvSummary(tv),
    overview: tv.overview ?? null,
    backdropUrl: tv.backdrop_path
      ? tmdbImage(tv.backdrop_path, IMAGE_SIZE.backdrop)
      : null,
    genres: tv.genres?.map((g) => g.name) ?? [],
    status: tv.status ?? null,
    releaseDate: tv.first_air_date || null,
    runtimeMin: tv.episode_run_time?.[0] ?? medianEpisodeRuntime(seasons),
    originCountries: originCountries(tv),
    externalIds: toExternalIds(String(tv.id), tv.external_ids),
    seasons,
    streamingOffers: toStreamingOffers(tv["watch/providers"]),
  };
}

/**
 * The services that include the title (subscription, free, with ads) in
 * each country, one entry per country and service. Undefined when the
 * response carried no `watch/providers` at all, which isn't "no offer".
 */
export function toStreamingOffers(
  providers: TmdbWatchProviders | undefined,
): ProviderStreamingOffer[] | undefined {
  if (!providers) return undefined;
  return Object.entries(providers.results ?? {}).flatMap(([region, offers]) => {
    const ids = new Set(
      [offers.flatrate, offers.free, offers.ads].flatMap(
        (list) => list?.map((p) => p.provider_id) ?? [],
      ),
    );
    return [...ids].map((providerId) => ({ region, providerId }));
  });
}

/**
 * `origin_country` names where a work comes from (The Dark Knight: US), where
 * `production_countries` lists every co-producer (GB, US). The latter only
 * stands in when TMDB leaves the former empty, as on some older entries.
 */
function originCountries(
  details: Pick<TmdbMovieDetails, "origin_country" | "production_countries">,
): string[] {
  const codes = details.origin_country?.length
    ? details.origin_country
    : (details.production_countries ?? []).map((c) => c.iso_3166_1);
  return [
    ...new Set(
      codes.map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)),
    ),
  ];
}

/**
 * TMDB leaves `episode_run_time` empty on most recent series, which used to
 * send their watch time to the generic per-type default. The median of the
 * episodes' own runtimes stands in, ignoring specials (season 0), which are
 * often a 3-minute recap or a feature-length film.
 */
function medianEpisodeRuntime(seasons: ProviderSeason[]): number | null {
  const runtimes = seasons
    .filter((s) => s.number !== 0)
    .flatMap((s) => s.episodes.map((e) => e.runtimeMin))
    .filter((r): r is number => r !== null && r > 0)
    .sort((a, b) => a - b);

  if (runtimes.length === 0) return null;

  const mid = Math.floor(runtimes.length / 2);
  return runtimes.length % 2 === 1
    ? runtimes[mid]
    : Math.round((runtimes[mid - 1] + runtimes[mid]) / 2);
}

export function toTvSeason(
  season: {
    season_number: number;
    name?: string | null;
  },
  detail: TmdbSeasonDetails,
): ProviderSeason {
  return {
    number: season.season_number,
    title: detail.name ?? season.name ?? null,
    overview: detail.overview?.trim() || null,
    coverUrl: detail.poster_path
      ? tmdbImage(detail.poster_path, IMAGE_SIZE.poster)
      : null,
    airDate: detail.air_date || null,
    // TMDB reports 0 for "nobody voted yet", indistinguishable from a real 0.
    voteAverage: detail.vote_average || null,
    episodes: (detail.episodes ?? []).map((e) => ({
      number: e.episode_number,
      title: e.name ?? null,
      airDate: e.air_date || null,
      // TMDB reports 0 as well as null for an unknown runtime.
      runtimeMin: e.runtime || null,
      overview: e.overview?.trim() || null,
      stillUrl: e.still_path ? tmdbImage(e.still_path, IMAGE_SIZE.still) : null,
      voteAverage: e.vote_count ? (e.vote_average ?? null) : null,
      voteCount: e.vote_count || null,
      episodeType: e.episode_type ?? null,
    })),
  };
}

/** A season's posters, in TMDB's order (best rated first). */
export function toSeasonImages(
  data: TmdbSeasonImages,
): SeasonImagesResponseDto {
  return {
    images: [...new Set((data.posters ?? []).map((p) => p.file_path))].map(
      (path) => tmdbImage(path, IMAGE_SIZE.posterLarge),
    ),
  };
}

/**
 * One episode's image gallery and videos, fetched live when its side panel
 * opens (one TMDB call per episode — never at sync time). Videos are kept to
 * YouTube, the only site the trailer lightbox embeds.
 */
export function toEpisodeMedia(
  data: TmdbEpisodeMedia,
): EpisodeMediaResponseDto {
  const paths = [
    ...(data.still_path ? [data.still_path] : []),
    ...(data.images?.stills ?? []).map((s) => s.file_path),
  ];
  return {
    images: [...new Set(paths)].map((path) =>
      tmdbImage(path, IMAGE_SIZE.stillLarge),
    ),
    videos: (data.videos?.results ?? [])
      .filter((v) => v.site === "YouTube")
      .map((v) => ({ key: v.key, type: v.type })),
  };
}

export function toExtras(
  type: MediaType,
  sourceId: string,
  data: TmdbExtras,
  omdbRatings: RatingResponseDto[],
  watchRegion: string,
): MediaExtrasResponseDto {
  const path = type === MediaType.MOVIE ? "movie" : "tv";
  const tmdbRating =
    data.vote_average && data.vote_count
      ? [
          {
            source: "TMDB",
            score: `${data.vote_average.toFixed(1)}/10 (${data.vote_count})`,
            url: `https://www.themoviedb.org/${path}/${sourceId}`,
          },
        ]
      : [];

  const region = data["watch/providers"]?.results?.[watchRegion];
  const directorRefs = tmdbDirectors(type, data);
  const summarize = (
    r: TmdbMovieResult & TmdbTvResult,
  ): MediaSummaryResponseDto =>
    type === MediaType.MOVIE ? toMovieSummary(r) : toTvSummary(r);

  return {
    watchProviders: {
      region: watchRegion,
      flatrate: toWatchProviders(region?.flatrate),
      free: toWatchProviders(region?.free),
      ads: toWatchProviders(region?.ads),
      rent: toWatchProviders(region?.rent),
      buy: toWatchProviders(region?.buy),
      link: region?.link ?? null,
    },
    cast: (data.credits?.cast ?? []).slice(0, 12).map((c) => ({
      id: String(c.id),
      name: c.name,
      role: c.character || null,
      photoUrl: c.profile_path
        ? tmdbImage(c.profile_path, IMAGE_SIZE.profile)
        : null,
    })),
    similar: (data.recommendations?.results ?? [])
      .slice(0, 12)
      .map((r) => summarize(r as TmdbMovieResult & TmdbTvResult)),
    ratings: [...tmdbRating, ...omdbRatings],
    images: (data.images?.backdrops ?? [])
      .slice(0, MAX_GALLERY_IMAGES)
      .map((b) => tmdbImage(b.file_path, IMAGE_SIZE.backdrop)),
    tagline: data.tagline?.trim() || null,
    directors: directorRefs.map((d) => d.name),
    directorRefs,
    productionCompanyRefs: toTmdbRefs(data.production_companies),
    networkRefs: toTmdbRefs(data.networks),
    trailerVideoId: pickTrailer(data.videos?.results),
    contentRating: certification(type, data),
  };
}

/**
 * Movies: the crew members credited as "Director". Series: TMDB's `credits`
 * append has no reliable per-series director, so the show's own creator(s)
 * (`created_by`, a base field) stand in instead.
 */
function tmdbDirectors(
  type: MediaType,
  data: TmdbExtras,
): CreatorRefResponseDto[] {
  return toTmdbRefs(
    type === MediaType.MOVIE
      ? (data.credits?.crew ?? []).filter((c) => c.job === "Director")
      : data.created_by,
  );
}

/** One ref per TMDB id, first occurrence kept. */
function toTmdbRefs(
  entities: { id: number; name: string }[] | undefined,
): CreatorRefResponseDto[] {
  const seen = new Set<number>();
  return (entities ?? [])
    .filter((e) => (seen.has(e.id) ? false : seen.add(e.id)))
    .map((e) => ({
      source: CreatorSource.TMDB,
      id: String(e.id),
      name: e.name,
    }));
}

/** Prefer an official trailer, else any trailer, else nothing. */
function pickTrailer(videos: TmdbVideo[] | undefined): string | null {
  const trailers = (videos ?? []).filter(
    (v) => v.site === "YouTube" && v.type === "Trailer",
  );
  const best = trailers.find((v) => v.official) ?? trailers[0];
  return best?.key ?? null;
}

/** Official certification for France, falling back to the US. */
function certification(type: MediaType, data: TmdbExtras): string | null {
  if (type === MediaType.MOVIE) {
    const byCountry = data.release_dates?.results ?? [];
    const region =
      byCountry.find((r) => r.iso_3166_1 === "FR") ??
      byCountry.find((r) => r.iso_3166_1 === "US");
    const cert = region?.release_dates.find(
      (d) => d.certification,
    )?.certification;
    return cert || null;
  }

  const byCountry = data.content_ratings?.results ?? [];
  const region =
    byCountry.find((r) => r.iso_3166_1 === "FR") ??
    byCountry.find((r) => r.iso_3166_1 === "US");
  return region?.rating || null;
}

// "Netflix Standard with Ads" is a cheaper Netflix plan, not another service:
// listed next to Netflix it shows the same logo twice.
const AD_TIER_SUFFIX = /\s+(?:Standard\s+)?with Ads$/i;

/**
 * Providers as the DTO carries them, in the given order, without the ad-tier
 * plans of a service already in the list.
 */
export function toWatchProviders(
  list?: TmdbWatchProvider[],
): WatchProviderResponseDto[] {
  const names = new Set((list ?? []).map((p) => p.provider_name.trim()));

  return (list ?? [])
    .filter((p) => {
      const base = p.provider_name.trim().replace(AD_TIER_SUFFIX, "");
      return base === p.provider_name.trim() || !names.has(base);
    })
    .map((p) => ({
      id: p.provider_id,
      name: p.provider_name.trim(),
      logoUrl: p.logo_path ? tmdbImage(p.logo_path, IMAGE_SIZE.logo) : null,
    }));
}

/** One `/discover` page. */
export interface TmdbDiscoverPage<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

/** A `/discover/tv` result, with the fields a premiere reads. */
export interface TmdbPremiereResult extends TmdbTvResult {
  overview?: string | null;
  backdrop_path?: string | null;
  popularity?: number;
}

/**
 * A premiere as the DTO carries it, or null for one the calendar leaves out:
 * no poster or date to show, or an anime (the premieres are series).
 */
export function toPremiere(
  result: TmdbPremiereResult,
  network: { id: number; name: string },
): PremiereResponseDto | null {
  const countries = result.origin_country ?? [];
  if (!result.poster_path || !result.first_air_date) return null;

  if (isTmdbAnime(result)) return null;

  return {
    sourceId: String(result.id),
    title: result.name,
    originalTitle:
      result.original_name && result.original_name !== result.name
        ? result.original_name
        : null,
    firstAirDate: result.first_air_date,
    networkId: network.id,
    networkName: network.name,
    originCountries: countries,
    overview: result.overview?.trim() || null,
    coverUrl: tmdbPosterUrl(result.poster_path),
    backdropUrl: result.backdrop_path
      ? tmdbImage(result.backdrop_path, IMAGE_SIZE.backdrop)
      : null,
    popularity: result.popularity ?? 0,
  };
}
