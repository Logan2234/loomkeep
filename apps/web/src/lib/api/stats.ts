import { type StatsDomainChoice } from "#lib/stats/stats-domain.js";
import type { StatsWindow, WatchStaleness } from "@loomkeep/shared/contracts";
import type { ProfilePreviewAudience } from "@loomkeep/shared/enums";
import { typedRequest } from "./generated/typed-request";

/** What's left in each enabled domain's pile, unfiltered. */
export const getStatsPiles = (domain: StatsDomainChoice = "ALL") =>
  typedRequest("/stats/pile", { query: { domain } });

export const getStatsOverview = (domain: StatsDomainChoice = "ALL") =>
  typedRequest("/stats/overview", { query: { domain } });

export const getStatsWorksByRating = (
  domain: StatsDomainChoice,
  rating: number,
) =>
  typedRequest("/stats/works", {
    query: { domain, rating: String(rating) },
  });

export const getStatsWorksByDecade = (
  domain: StatsDomainChoice,
  decade: number,
) =>
  typedRequest("/stats/works", {
    query: { domain, decade: String(decade) },
  });

/** The last 365 days, day by day. */
export const getActivityYear = (domain: StatsDomainChoice) =>
  typedRequest("/stats/year", { query: { domain } });

export const getVideoStats = () => typedRequest("/stats/video");

export const getVideoSeries = (kind: WatchStaleness) =>
  typedRequest("/stats/video/series", { query: { kind } });

export const getGameStats = () => typedRequest("/stats/games");

export const getBookStats = () => typedRequest("/stats/books");

export const getMusicStats = () => typedRequest("/stats/music");

export const getPodcastStats = () => typedRequest("/stats/podcasts");

export const getDormantPodcasts = (kind: WatchStaleness) =>
  typedRequest("/stats/podcasts/shows", { query: { kind } });

export const getPodcastTemporal = (period: StatsWindow) =>
  typedRequest("/stats/podcasts/temporal", { query: { period } });

export const getVideoTemporal = (period: StatsWindow = "ALL") =>
  typedRequest("/stats/video/temporal", { query: { period } });

export const getSocialStats = () => typedRequest("/stats/social");

/** The « Mon année » counters for the viewer's own calendar year. */
export const getMyYear = (year: number) =>
  typedRequest("/stats/my-year", { query: { year: String(year) } });

/** A profile's « En chiffres »: the viewer's `year`, and since the start. */
export const getProfileFigures = (
  username: string,
  year: number,
  profilePreview?: ProfilePreviewAudience,
) =>
  typedRequest("/stats/profiles/{username}/figures", {
    params: { username },
    query: { year: String(year) },
    profilePreview,
  });

/** What the viewer was on around `date` (local YYYY-MM-DD) a year ago. */
/** The same day of the `years` before, the latest first. */
export const getOnThisDay = (date: string, years = 1) =>
  typedRequest("/stats/on-this-day", {
    query: { date, years: String(years) },
  });
