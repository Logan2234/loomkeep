import type {
  PodcastEntryDto,
  PodcastProgressDto,
} from "#lib/api/generated/contracts.js";
import { PODCAST_STATUS_META } from "#lib/constants/status-labels.js";
import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";

type Wave = PodcastProgressDto["wave"];

export interface PodcastProgressWords {
  title: string;
  text: string | null;
  /** Nothing left to hear: green. */
  done: boolean;
}

/** Where the viewer stands in a show, in the words its page opens with. */
export function podcastProgress(
  progress: PodcastProgressDto,
  entry: Pick<PodcastEntryDto, "status"> | null,
  rhythm: string | null,
): PodcastProgressWords {
  const { total, heard, episodesToListen: waiting, waitingMin } = progress;
  const heardText =
    heard === 0
      ? null
      : heard === 1
        ? m.podcast_heard_one({ count: 1 })
        : m.podcast_heard_many({ count: heard });
  const totalTitle =
    total === 0
      ? m.podcast_episodes_empty()
      : total === null
        ? m.podcast_episodes_latest()
        : total === 1
          ? m.podcast_episode_total_one({ count: 1 })
          : m.podcast_episode_total_many({ count: total });

  switch (entry?.status) {
    case "DROPPED":
      return {
        title: PODCAST_STATUS_META.DROPPED.label,
        text: heardText,
        done: false,
      };
    case "LISTENED":
      return {
        title: PODCAST_STATUS_META.LISTENED.label,
        text: heardText,
        done: true,
      };

    case "LISTENING":
      if (waiting > 0) {
        const time =
          waitingMin &&
          `${progress.waitingEstimated ? "~" : ""}${formatRuntime(waitingMin)}`;
        return {
          title:
            waiting === 1
              ? m.podcast_to_listen_one({ count: 1 })
              : m.podcast_to_listen_many({ count: waiting }),
          text: time ? m.podcast_time_ahead({ time }) : null,
          done: false,
        };
      }

      if (!progress.next && total !== 0) {
        return {
          title: m.podcast_episodes_caught_up(),
          text: heardText,
          done: true,
        };
      }
  }

  return { title: totalTitle, text: heardText ?? rhythm, done: false };
}

const FLAT = 0.18;

/**
 * How tall each bar is, 0 to 1. One episode far longer than the others stops
 * at twice the usual length rather than flatten them all; an unknown length
 * counts as the usual one.
 */
export function barHeights(wave: Wave): number[] {
  const usual = usualSeconds(wave);
  if (usual === null) return wave.map(() => 0.5);
  const lengths = wave.map((episode) =>
    Math.min(episode.durationSec || usual, usual * 2),
  );
  const longest = Math.max(...lengths);
  return lengths.map((length) => FLAT + (1 - FLAT) * (length / longest));
}

/** The median length of the show's latest episodes; null when none is known. */
export function usualSeconds(wave: Wave): number | null {
  return median(wave.flatMap((episode) => episode.durationSec || []));
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
}
