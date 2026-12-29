import type { ListenTotals } from "../../podcasts/podcast-listens.queries";
import type { PodcastRankResponseDto } from "../../stats/dto/podcast-stats-response.dto";

/**
 * Apple's main categories, which Podcast Index splits into single words
 * ("Society", "Culture") mixed with those of their subcategories ("Personal",
 * "Daily"), meaningless alone. A feed naming a subcategory names its main one
 * too, so only these are counted.
 */
const MAIN_CATEGORIES: Record<string, string> = {
  arts: "Arts",
  business: "Business",
  comedy: "Comedy",
  education: "Education",
  fiction: "Fiction",
  government: "Government",
  history: "History",
  health: "Health & Fitness",
  fitness: "Health & Fitness",
  kids: "Kids & Family",
  family: "Kids & Family",
  leisure: "Leisure",
  music: "Music",
  news: "News",
  religion: "Religion & Spirituality",
  spirituality: "Religion & Spirituality",
  science: "Science",
  society: "Society & Culture",
  culture: "Society & Culture",
  sports: "Sports",
  technology: "Technology",
  truecrime: "True Crime",
  tv: "TV & Film",
  film: "TV & Film",
};

export function mainCategories(genres: string[]): string[] {
  const main = genres.flatMap(
    (genre) => MAIN_CATEGORIES[genre.toLowerCase().replaceAll(" ", "")] ?? [],
  );
  return [...new Set(main)];
}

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
