import { m } from "#lib/paraglide/messages.js";

// TMDB's and IGDB's genres and Apple's podcast categories, by the English name the catalogue stores. IGDB has
// no other language, and TMDB leaves some in English whatever the language.
const LABELS: Record<string, () => string> = {
  Action: m.work_genre_action,
  Adventure: m.work_genre_adventure,
  Animation: m.work_genre_animation,
  Comedy: m.work_genre_comedy,
  Documentary: m.work_genre_documentary,
  Drama: m.work_genre_drama,
  Family: m.work_genre_family,
  Fantasy: m.work_genre_fantasy,
  History: m.work_genre_history,
  Horror: m.work_genre_horror,
  Music: m.common_Music,
  Mystery: m.work_genre_mystery,
  "Science Fiction": m.work_genre_science_fiction,
  "TV Movie": m.work_genre_tv_movie,
  War: m.work_genre_war,
  "Action & Adventure": m.work_genre_action_adventure,
  Kids: m.work_genre_kids,
  News: m.work_genre_news,
  Reality: m.work_genre_reality,
  "Sci-Fi & Fantasy": m.work_genre_sci_fi_fantasy,
  Soap: m.work_genre_soap,
  Talk: m.work_genre_talk,
  "War & Politics": m.work_genre_war_politics,
  "Point-and-click": m.work_genre_point_and_click,
  Fighting: m.work_genre_fighting,
  Shooter: m.work_genre_shooter,
  Platform: m.work_genre_platform,
  Puzzle: m.work_genre_puzzle,
  Racing: m.work_genre_racing,
  "Real Time Strategy (RTS)": m.work_genre_rts,
  "Role-playing (RPG)": m.work_genre_rpg,
  Simulator: m.work_genre_simulator,
  Strategy: m.work_genre_strategy,
  "Turn-based strategy (TBS)": m.work_genre_tbs,
  Tactical: m.work_genre_tactical,
  "Hack and slash/Beat 'em up": m.work_genre_hack_and_slash,
  "Quiz/Trivia": m.work_genre_quiz,
  Pinball: m.work_genre_pinball,
  Indie: m.work_genre_indie,
  "Visual Novel": m.work_genre_visual_novel,
  "Card & Board Game": m.work_genre_card_board,
  Arts: m.work_genre_arts,
  Business: m.work_genre_business,
  Education: m.work_genre_education,
  Fiction: m.work_genre_fiction,
  Government: m.work_genre_government,
  "Health & Fitness": m.work_genre_health_fitness,
  "Kids & Family": m.work_genre_kids_family,
  Leisure: m.work_genre_leisure,
  "Religion & Spirituality": m.work_genre_religion,
  Science: m.work_genre_science,
  "Society & Culture": m.work_genre_society_culture,
  Sports: m.work_genre_sports,
  Technology: m.work_genre_technology,
  "True Crime": m.work_genre_true_crime,
  "TV & Film": m.work_genre_tv_film,
};

/** A genre in the reader's language, or as the source names it. */
export function genreLabel(genre: string): string {
  return LABELS[genre]?.() ?? genre;
}

/**
 * A ranking of genres, named. Works stored before the catalogue settled on
 * English can carry a localized genre: both names then make one line.
 */
export function genreRanking(
  genres: { genre: string; count: number }[],
): { label: string; value: number }[] {
  const byLabel = new Map<string, number>();

  for (const { genre, count } of genres) {
    const label = genreLabel(genre);
    byLabel.set(label, (byLabel.get(label) ?? 0) + count);
  }

  return [...byLabel]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}
