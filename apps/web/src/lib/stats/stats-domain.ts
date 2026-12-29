import { DOMAINS } from "#lib/constants/domains.js";
import { m } from "#lib/paraglide/messages.js";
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
export const STATUS_BUCKET_COLOR: Record<StatsStatusBucket, string> = {
  PLANNED: "var(--dim)",
  IN_PROGRESS: "var(--accent)",
  DONE: "var(--success)",
  DROPPED: "var(--danger)",
};

export type StatsDomainChoice = "ALL" | StatsDomain;
