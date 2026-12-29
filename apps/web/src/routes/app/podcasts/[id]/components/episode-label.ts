import type { PodcastEpisodeDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import {
  DATE_MEDIUM_OPTIONS,
  formatDate,
  formatRuntime,
} from "#lib/ui/format.js";

const TYPE_LABELS: Record<PodcastEpisodeDto["type"], (() => string) | null> = {
  FULL: null,
  TRAILER: m.media_trailer,
  BONUS: m.podcast_episode_bonus,
};

/**
 * "Trailer · 18 Dec 2026 · 52 min · S3 E19": what the feed says, no more.
 * Undated in the list, which shows the day on its own.
 */
export function episodeFacts(episode: PodcastEpisodeDto, dated = true): string {
  const { season, number, durationSec } = episode;
  return [
    TYPE_LABELS[episode.type]?.(),
    dated && formatDate(episode.publishedAt, DATE_MEDIUM_OPTIONS),
    // Under a minute, the length is more likely wrong than short.
    durationSec && durationSec >= 60 && formatRuntime(durationSec / 60),
    season && number && m.podcast_episode_season_number({ season, number }),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Null without a known date: the tick already says it was heard. */
export function listenedLabel(episode: PodcastEpisodeDto): string | null {
  if (!episode.lastListenedAt) return null;
  const date = formatDate(episode.lastListenedAt, DATE_MEDIUM_OPTIONS);
  return episode.listenCount > 1
    ? m.podcast_episode_listened_on_count({ date, count: episode.listenCount })
    : m.podcast_episode_listened_on({ date });
}
