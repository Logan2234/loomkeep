import type { WorkTargetType } from "../enums";
import type { StatsDomain } from "./stats";

/** Minimal display info for the work a review targets. */
export interface ReviewTargetSummaryDto {
  title: string;
  imageUrl: string | null;
  /**
   * Client route to the work's detail page (e.g. `/games/1234`), or null when
   * the target has no browsable page. Built server-side from the canonical
   * source id so the client needn't know the URL scheme. A season or episode
   * resolves to its series' page.
   */
  href: string | null;
  /** Set for a SEASON or EPISODE target; `title`/`imageUrl` are the series'. */
  seasonNumber?: number | null;
  /** Set for an EPISODE target only. */
  episodeNumber?: number | null;
}

export const REVIEW_TARGET_DOMAIN: Record<WorkTargetType, StatsDomain> = {
  MEDIA: "MEDIA",
  SEASON: "MEDIA",
  EPISODE: "MEDIA",
  GAME: "GAMES",
  BOOK: "BOOKS",
  MUSIC: "MUSIC",
};

/** Max length of a review's optional text (frontend + backend DTO). */
export const REVIEW_TEXT_MAX_LENGTH = 2000;

/** Ratings go from 0 to 10 in half points; imports keep this grid too. */
export const RATING_STEP = 0.5;

/** How many upvotes on one review trigger the aggregated notification. */
export const REVIEW_VOTE_NOTIFY_THRESHOLD = 10;
