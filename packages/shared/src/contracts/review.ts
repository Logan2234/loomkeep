import type { WorkDomain } from "../catalog/work-domains";
import type { WorkTargetType } from "../enums";

export const REVIEW_TARGET_DOMAIN: Record<WorkTargetType, WorkDomain> = {
  MEDIA: "MEDIA",
  SEASON: "MEDIA",
  EPISODE: "MEDIA",
  GAME: "GAMES",
  BOOK: "BOOKS",
  MUSIC: "MUSIC",
  PODCAST: "PODCASTS",
};

/** Max length of a review's optional text (frontend + backend DTO). */
export const REVIEW_TEXT_MAX_LENGTH = 2000;

/** Ratings go from 0 to 10 in half points; imports keep this grid too. */
export const RATING_MIN = 0;
export const RATING_MAX = 10;
export const RATING_STEP = 0.5;

/** How many upvotes on one review trigger the aggregated notification. */
export const REVIEW_VOTE_NOTIFY_THRESHOLD = 10;
