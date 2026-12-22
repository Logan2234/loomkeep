import type { MediaType } from "@loomkeep/shared/enums";
import { getLocale } from "../paraglide/runtime.js";
import type { DiscoverDto } from "./generated/contracts";
import { typedRequest } from "./generated/typed-request";

export type DiscoverShelf = DiscoverDto["shelves"][number];

/** Past this, a backdrop does better with its own fallback. */
const SHOWCASE_TIMEOUT_MS = 5000;

/** Covers for the backdrop of the landing and sign-in pages, public. */
export const getShowcase = () =>
  typedRequest("/showcase", { timeoutMs: SHOWCASE_TIMEOUT_MS });

export function searchCatalog(query: string, type?: MediaType, page = 1) {
  return typedRequest("/media/search", {
    query: {
      q: query,
      lang: getLocale(),
      type,
      page: page > 1 ? page : undefined,
    },
  });
}

// `region` undefined: the API picks it from the browser's language.
export function getMediaExtras(
  source: string,
  sourceId: string,
  type: MediaType,
  region: string | undefined,
) {
  return typedRequest("/media/{source}/{id}/extras", {
    params: { source: source.toLowerCase(), id: sourceId },
    query: { type, lang: getLocale(), region },
  });
}

/** A TMDB series episode's stills and videos, live. */
export const getEpisodeMedia = (
  sourceId: string,
  season: number,
  episode: number,
) =>
  typedRequest("/media/tmdb/{id}/seasons/{season}/episodes/{episode}/media", {
    params: { id: sourceId, season: String(season), episode: String(episode) },
    query: { lang: getLocale() },
  });

/** A TMDB series season's posters, live. */
export const getSeasonImages = (sourceId: string, season: number) =>
  typedRequest("/media/tmdb/{id}/seasons/{season}/images", {
    params: { id: sourceId, season: String(season) },
    query: { lang: getLocale() },
  });

/** Series premiering over the next eight weeks, soonest first. */
export const getPremieres = () =>
  typedRequest("/media/premieres", { query: { lang: getLocale() } });

/** Which discovery shelves the search page shows, and for which country. */
export const getDiscover = () => typedRequest("/media/discover");

/** One page of a discovery shelf (20 titles a page, from TMDB). */
export const getDiscoverShelf = (shelf: DiscoverShelf, page = 1) =>
  typedRequest("/media/discover/{shelf}", {
    params: { shelf },
    query: { lang: getLocale(), page: page > 1 ? page : undefined },
  });

export const getWatchProviderCatalog = (region: string | undefined) =>
  typedRequest("/media/watch-providers", { query: { region } });

export const getCastDetail = (source: string, id: string) =>
  typedRequest("/media/{source}/person/{id}", {
    params: { source: source.toLowerCase(), id },
  });

// Addressed by catalogue identity — `type` implies the source, so no source
// segment is needed in the URL.
export function getMediaDetail(type: MediaType, sourceId: string) {
  return typedRequest("/media/{type}/{id}", {
    params: { type: type.toLowerCase(), id: sourceId },
    query: { lang: getLocale() },
  });
}

export function getMediaSaga(type: MediaType, sourceId: string) {
  return typedRequest("/media/{type}/{id}/saga", {
    params: { type: type.toLowerCase(), id: sourceId },
    query: { lang: getLocale() },
  });
}
