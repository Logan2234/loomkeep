export const PODCAST_SORT_KEYS = [
  "waiting",
  "waitingTime",
  "activity",
  "added",
  "title",
  "author",
  "rating",
  "finished",
  "started",
  "latest",
  "status",
] as const;
export type PodcastSortKey = (typeof PODCAST_SORT_KEYS)[number];

/** The shows with episodes waiting, or those being followed with none. */
export const PODCAST_BACKLOG_FILTERS = ["LATE", "UP_TO_DATE"] as const;
export type PodcastBacklogFilter = (typeof PODCAST_BACKLOG_FILTERS)[number];

export type EpisodeListenBatchAction = "listen" | "relisten" | "unlisten";
