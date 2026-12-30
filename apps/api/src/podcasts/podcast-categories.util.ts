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
