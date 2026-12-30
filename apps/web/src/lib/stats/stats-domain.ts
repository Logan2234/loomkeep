import { DOMAINS } from "#lib/constants/domains.js";
import { PODCAST_STATUS_LABELS } from "#lib/constants/status-labels.js";
import { m } from "#lib/paraglide/messages.js";
import type {
  StatsDomain,
  StatsStatusBucket,
} from "@loomkeep/shared/contracts";
import type { PodcastStatus } from "@loomkeep/shared/enums";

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
export const STATUS_BUCKET_LABEL: Record<StatsStatusBucket, string> = {
  get PLANNED() {
    return m.library_status_planned();
  },
  get IN_PROGRESS() {
    return m.library_status_in_progress();
  },
  get DONE() {
    return m.library_status_completed();
  },
  get DROPPED() {
    return m.library_status_dropped();
  },
};
/** A podcast's steps in its own words, as in its library. */
const PODCAST_BUCKET_STATUS = {
  PLANNED: "TO_LISTEN",
  IN_PROGRESS: "LISTENING",
  DONE: "LISTENED",
  DROPPED: "DROPPED",
} satisfies Record<StatsStatusBucket, PodcastStatus>;

export const statusBucketLabel = (
  domain: StatsDomain,
  bucket: StatsStatusBucket,
): string =>
  domain === "PODCASTS"
    ? PODCAST_STATUS_LABELS[PODCAST_BUCKET_STATUS[bucket]]
    : STATUS_BUCKET_LABEL[bucket];

export const STATUS_BUCKET_COLOR: Record<StatsStatusBucket, string> = {
  PLANNED: "var(--dim)",
  IN_PROGRESS: "var(--accent)",
  DONE: "var(--success)",
  DROPPED: "var(--danger)",
};

export type StatsDomainChoice = "ALL" | StatsDomain;
