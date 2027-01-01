import {
  BOOK_STATUS_META,
  GAME_STATUS_META,
  MEDIA_STATUS_META,
  MUSIC_STATUS_META,
  PODCAST_STATUS_META,
} from "#lib/constants/status-labels.js";
import { STATUS_LOOKS, type StatusTone } from "#lib/constants/status-looks.js";
import { m } from "#lib/paraglide/messages.js";
import type { WorkDomain } from "@loomkeep/shared/catalog";

const STATUS_META: Record<WorkDomain, Record<string, { label: string }>> = {
  MEDIA: MEDIA_STATUS_META,
  BOOKS: BOOK_STATUS_META,
  GAMES: GAME_STATUS_META,
  MUSIC: MUSIC_STATUS_META,
  PODCASTS: PODCAST_STATUS_META,
};

const TONES: Record<StatusTone, string> = {
  idle: "text-accent",
  active: "text-accent",
  paused: "text-soft",
  done: "text-success",
  dropped: "text-danger",
};

export interface WorkStatus {
  domain: WorkDomain;
  status: string;
  /** A film is watched, a series finished. */
  movie?: boolean;
}

/** The viewer's status as a word and its colour, for a line of text. */
export function statusText({ domain, status, movie }: WorkStatus): {
  label: string;
  tone: string;
} {
  return {
    label:
      movie && status === "COMPLETED"
        ? m.work_seen_once()
        : STATUS_META[domain][status].label,
    tone: TONES[STATUS_LOOKS[domain][status].tone],
  };
}
