export const PODCAST_SORT_KEYS = [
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
