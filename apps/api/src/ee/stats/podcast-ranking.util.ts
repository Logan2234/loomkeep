import type { ListenTotals } from "../../podcasts/podcast-listens.queries";
import type { PodcastRankResponseDto } from "../../stats/dto/podcast-stats-response.dto";

/** Adds shows' listens up by label, by time then by episodes. */
export function rankListens<T extends ListenTotals>(
  shows: T[],
  labelsOf: (show: T) => string[],
): PodcastRankResponseDto[] {
  const byLabel = new Map<string, { seconds: number; episodes: number }>();

  for (const show of shows) {
    for (const label of labelsOf(show)) {
      const total = byLabel.get(label) ?? { seconds: 0, episodes: 0 };
      total.seconds += show.seconds;
      total.episodes += show.listens;
      byLabel.set(label, total);
    }
  }

  return [...byLabel]
    .sort(([, a], [, b]) => b.seconds - a.seconds || b.episodes - a.episodes)
    .map(([label, { seconds, episodes }]) => ({
      label,
      durationMin: Math.round(seconds / 60),
      episodes,
    }));
}
