import type { IconName } from "#lib/types/icon-name.js";
import type { WorkDomain } from "@loomkeep/shared/catalog";

export type StatusTone = "idle" | "active" | "paused" | "done" | "dropped";

/**
 * How each domain's statuses read at a glance: to do, under way, paused, done
 * or dropped — the status badge's colours, the friends' columns on a work.
 */
export const STATUS_LOOKS: Record<
  WorkDomain,
  Record<string, { tone: StatusTone; icon: IconName }>
> = {
  MEDIA: {
    PLANNED: { tone: "idle", icon: "tv" },
    WATCHING: { tone: "active", icon: "play" },
    REWATCHING: { tone: "active", icon: "refresh" },
    UP_TO_DATE: { tone: "done", icon: "calendar" },
    COMPLETED: { tone: "done", icon: "check" },
    DROPPED: { tone: "dropped", icon: "x" },
  },
  BOOKS: {
    TO_READ: { tone: "idle", icon: "book" },
    READING: { tone: "active", icon: "book-open" },
    PAUSED: { tone: "paused", icon: "pause" },
    READ: { tone: "done", icon: "check" },
    DROPPED: { tone: "dropped", icon: "x" },
  },
  GAMES: {
    BACKLOG: { tone: "idle", icon: "gamepad" },
    ONGOING: { tone: "active", icon: "infinity" },
    PLAYING: { tone: "active", icon: "play" },
    PAUSED: { tone: "paused", icon: "pause" },
    COMPLETED: { tone: "done", icon: "check" },
    DROPPED: { tone: "dropped", icon: "x" },
  },
  MUSIC: {
    TO_LISTEN: { tone: "idle", icon: "music" },
    LISTENING: { tone: "active", icon: "play" },
    LISTENED: { tone: "done", icon: "check" },
    DROPPED: { tone: "dropped", icon: "x" },
  },
  PODCASTS: {
    TO_LISTEN: { tone: "idle", icon: "podcast" },
    LISTENING: { tone: "active", icon: "play" },
    LISTENED: { tone: "done", icon: "check" },
    DROPPED: { tone: "dropped", icon: "x" },
  },
};
