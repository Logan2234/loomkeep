import { getLocale } from "../paraglide/runtime.js";
import { typedRequest } from "./generated/typed-request";

/**
 * Works across every enabled domain, best match first. `local`: only what
 * the instance already knows, answered at once while the catalogues are
 * asked.
 */
export const searchWorks = (query: string, scope: "local" | "all") =>
  typedRequest("/search/works", {
    query: { q: query, scope, lang: getLocale() },
  });

/** The member's latest additions, latest first: a few of each domain. */
export const getRecentWorks = () => typedRequest("/search/works/recent");

/**
 * People, studios and franchises whose name matches, strong matches first.
 * `people`: only people, more of each.
 */
export const searchCreators = (query: string, scope: "all" | "people") =>
  typedRequest("/search/creators", {
    query: { q: query, scope, lang: getLocale() },
  });
