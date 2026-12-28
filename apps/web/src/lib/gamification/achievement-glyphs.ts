/**
 * The drawings of `AchievementGlyph`, one per achievement, named after its key
 * (the family's for a tiered one). None serves twice: each tells what that
 * achievement asks for.
 */
export const ACHIEVEMENT_GLYPHS = [
  "first_episode",
  "cinephile",
  "episode_watcher",
  "series_finisher",
  "book_finisher",
  "game_finisher",
  "pages_reader",
  "hours_played",
  "marathon",
  "night_owl",
  "early_bird",
  "streak",
  "world_tour",
  "decades",
  "genres",
  "omnivore",
  "big_screen",
  "saga_finisher",
  "worth_the_wait",
  "well_rounded",
  "halloween",
  "contemporary",
  "new_year_finish",
  "first_comment",
  "chatterbox",
  "crowd_favorite",
  "standing_ovation",
  "first_list",
  "curator",
  "followers",
  "has_friends",
  "one_sided",
  "locked_down",
  "member_since",
  "fresh_start",
  "profile_complete",
  "premiere_seance",
  "no_favorites",
  "full_inventory",
  "guilty_pleasure",
  "hidden_gem",
  "full_circle",
  "cult_film",
  "bedside_book",
  "comfort_game",
  "repeat_album",
  "anniversary",
  "welcome_back",
  "phoenix",
  "double_life",
  "icebreaker",
  "first_take",
  "curious_cat",
] as const;

export type AchievementGlyphName = (typeof ACHIEVEMENT_GLYPHS)[number];

export function isAchievementGlyph(name: string): name is AchievementGlyphName {
  return (ACHIEVEMENT_GLYPHS as readonly string[]).includes(name);
}
