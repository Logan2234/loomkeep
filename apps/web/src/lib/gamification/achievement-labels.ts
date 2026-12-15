import type { AchievementDto } from "#lib/api/generated/contracts.js";
// Shared by the achievements page, profile badge showcase, and unlock bubble.
import { m } from "#lib/paraglide/messages.js";
import type { IconName } from "#lib/types/icon-name.js";
import type { AchievementFamily } from "@loomkeep/shared/contracts";

/**
 * Names and descriptions are keyed by the achievement's own registry key
 * (`gamification_<key>_name` / `_description`), so they are
 * looked up by construction rather than through an explicit map like
 * `errors.ts`'s: the keys arrive from the API as plain strings, so a map
 * would buy no compile-time completeness check for its 100-odd entries. `m`
 * is a namespace object of every message, already imported whole everywhere
 * in the app, so indexing it costs nothing extra.
 */
const messages = m as unknown as Record<string, (() => string) | undefined>;

/** The name is shared by every tier of a family (`gamification_cinephile_name`). */
export function achievementName(entry: AchievementDto): string {
  if (entry.key === null) return m.gamification_secret_locked_name();
  return achievementNameByKey(entry.tierOf ?? entry.key);
}

/** For a family key (a tier's `tierOf`), or a key without tiers. */
export function achievementNameByKey(key: string): string {
  // eslint-disable-next-line paraglide/no-dynamic-message-access -- see above
  return messages[`gamification_${key}_name`]?.() ?? key;
}

/** The description is per tier — it carries that tier's threshold. */
export function achievementDescription(entry: AchievementDto): string {
  if (entry.key === null) return m.gamification_secret_locked_description();
  // eslint-disable-next-line paraglide/no-dynamic-message-access -- see above
  return messages[`gamification_${entry.key}_description`]?.() ?? "";
}

// Anything unmapped falls back to its page family's glyph.
const GROUP_ICON: Record<string, IconName> = {
  first_episode: "footprint",
  cinephile: "play",
  episode_watcher: "tv",
  series_finisher: "check",
  book_finisher: "book",
  game_finisher: "gamepad",
  pages_reader: "book-open",
  hours_played: "timer",
  marathon: "activity",
  night_owl: "moon",
  early_bird: "sun",
  streak: "flame",
  full_circle: "circle-arrow",
  welcome_back: "circle-arrow",
  phoenix: "flame",
  cult_film: "play",
  bedside_book: "book",
  comfort_game: "gamepad",
  repeat_album: "music",
  decades: "hourglass",
  genres: "compass",
  omnivore: "sparkles",
  hidden_gem: "compass",
  big_screen: "monitor",
  saga_finisher: "library",
  worth_the_wait: "hourglass",
  well_rounded: "star",
  full_inventory: "archive",
  guilty_pleasure: "mask",
  halloween: "pumpkin",
  contemporary: "calendar",
  new_year_finish: "shooting-star",
  anniversary: "calendar",
  first_comment: "message",
  chatterbox: "message",
  icebreaker: "message",
  first_take: "edit",
  crowd_favorite: "star",
  standing_ovation: "star",
  first_list: "list",
  curator: "list",
  followers: "users",
  has_friends: "users",
  one_sided: "users",
  locked_down: "lock",
  member_since: "hourglass",
  fresh_start: "download",
  profile_complete: "user",
  premiere_seance: "flag",
  no_favorites: "eye-off",
  double_life: "mask",
  curious_cat: "search",
};

const FAMILY_ICON: Record<AchievementFamily, IconName> = {
  volume: "library",
  ritual: "flame",
  exploration: "compass",
  completion: "check",
  seasonal: "calendar",
  social: "users",
  account: "user",
  misc: "sparkles",
};

export function entryIcon(entry: AchievementDto): IconName {
  if (entry.key === null) return "question";
  return GROUP_ICON[entry.tierOf ?? entry.key] ?? FAMILY_ICON[entry.family];
}
