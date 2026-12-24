import { FEEDBACK_URL, GITHUB_REPO_URL } from "@loomkeep/shared/catalog";

export {
  CHANGELOG_URL,
  DOCS_URL,
  FEEDBACK_URL,
  GITHUB_REPO_URL,
  ROADMAP_URL,
  STATUS_URL,
} from "@loomkeep/shared/catalog";
export const FEEDBACK_BUG_REPORTS_URL = `${FEEDBACK_URL}/?board=bug-reports`;
export const FEEDBACK_FEATURE_REQUESTS_URL = `${FEEDBACK_URL}/?board=feature-requests`;
// The newest Android release (ci.yml publishes every one under this name).
export const ANDROID_APK_URL = `${GITHUB_REPO_URL}/releases/latest/download/loomkeep-android.apk`;

export const TMDB_API = "https://www.themoviedb.org/";
// The AniList import, coming back from its data export, keeps its logo.
export const ANILIST_API = "https://anilist.co/";
export const OMDB_API = "https://www.omdbapi.com/";
export const IGDB_API = "https://www.igdb.com/";
export const OPENLIBRARY_API = "https://openlibrary.org/";
export const MUSICBRAINZ_API = "https://musicbrainz.org/";
export const PODCAST_INDEX = "https://podcastindex.org/";

/** The license of Wikipedia's text. */
export const CC_BY_SA = {
  name: "CC BY-SA 4.0",
  url: "https://creativecommons.org/licenses/by-sa/4.0/",
};

export const imdbPersonUrl = (id: string): string =>
  `https://www.imdb.com/name/${id}/`;

export const wikidataUrl = (id: string): string =>
  `https://www.wikidata.org/wiki/${id}`;
