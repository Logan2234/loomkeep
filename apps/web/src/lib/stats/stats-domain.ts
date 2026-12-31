import { DOMAINS } from "#lib/constants/domains.js";
import {
  BOOK_STATUS_LABELS,
  GAME_STATUS_LABELS,
  MEDIA_STATUS_META,
  MUSIC_STATUS_LABELS,
  PODCAST_STATUS_LABELS,
} from "#lib/constants/status-labels.js";
import type {
  StatsDomain,
  StatsStatusBucket,
} from "@loomkeep/shared/contracts";

export const STATS_DOMAIN_LABEL: Record<StatsDomain, string> = {
  get MEDIA() {
    return DOMAINS.MEDIA.label;
  },
  get GAMES() {
    return DOMAINS.GAMES.label;
  },
  get BOOKS() {
    return DOMAINS.BOOKS.label;
  },
  get MUSIC() {
    return DOMAINS.MUSIC.label;
  },
  get PODCASTS() {
    return DOMAINS.PODCASTS.label;
  },
};

// The shared status funnel (dim to-do → amber in-progress → green done → red
// dropped), shown when the overview is filtered to a single domain.
export const STATUS_BUCKET_ORDER: StatsStatusBucket[] = [
  "PLANNED",
  "IN_PROGRESS",
  "DONE",
  "DROPPED",
];
/** Each domain's steps in its own words, as in its library. */
const DOMAIN_BUCKET_LABEL: Record<
  StatsDomain,
  Record<StatsStatusBucket, () => string>
> = {
  MEDIA: {
    PLANNED: () => MEDIA_STATUS_META.PLANNED.label,
    IN_PROGRESS: () => MEDIA_STATUS_META.WATCHING.label,
    DONE: () => MEDIA_STATUS_META.COMPLETED.label,
    DROPPED: () => MEDIA_STATUS_META.DROPPED.label,
  },
  GAMES: {
    PLANNED: () => GAME_STATUS_LABELS.BACKLOG,
    IN_PROGRESS: () => GAME_STATUS_LABELS.PLAYING,
    DONE: () => GAME_STATUS_LABELS.COMPLETED,
    DROPPED: () => GAME_STATUS_LABELS.DROPPED,
  },
  BOOKS: {
    PLANNED: () => BOOK_STATUS_LABELS.TO_READ,
    IN_PROGRESS: () => BOOK_STATUS_LABELS.READING,
    DONE: () => BOOK_STATUS_LABELS.READ,
    DROPPED: () => BOOK_STATUS_LABELS.DROPPED,
  },
  MUSIC: {
    PLANNED: () => MUSIC_STATUS_LABELS.TO_LISTEN,
    IN_PROGRESS: () => MUSIC_STATUS_LABELS.LISTENING,
    DONE: () => MUSIC_STATUS_LABELS.LISTENED,
    DROPPED: () => MUSIC_STATUS_LABELS.DROPPED,
  },
  PODCASTS: {
    PLANNED: () => PODCAST_STATUS_LABELS.TO_LISTEN,
    IN_PROGRESS: () => PODCAST_STATUS_LABELS.LISTENING,
    DONE: () => PODCAST_STATUS_LABELS.LISTENED,
    DROPPED: () => PODCAST_STATUS_LABELS.DROPPED,
  },
};

export const statusBucketLabel = (
  domain: StatsDomain,
  bucket: StatsStatusBucket,
): string => DOMAIN_BUCKET_LABEL[domain][bucket]();

export const STATUS_BUCKET_COLOR: Record<StatsStatusBucket, string> = {
  PLANNED: "var(--dim)",
  IN_PROGRESS: "var(--accent)",
  DONE: "var(--success)",
  DROPPED: "var(--danger)",
};

export type StatsDomainChoice = "ALL" | StatsDomain;
