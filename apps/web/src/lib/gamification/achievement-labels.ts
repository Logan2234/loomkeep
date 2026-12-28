import type { AchievementDto } from "#lib/api/generated/contracts.js";
// Shared by the achievements page, profile badge showcase, and unlock bubble.
import { m } from "#lib/paraglide/messages.js";
import type { IconName } from "#lib/types/icon-name.js";
import type { AchievementFamily } from "@loomkeep/shared/contracts";
import {
  type AchievementGlyphName,
  isAchievementGlyph,
} from "./achievement-glyphs.js";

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

// For an achievement the API knows and this build has no drawing of yet.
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

export function entryIcon(
  entry: AchievementDto,
): IconName | AchievementGlyphName {
  if (entry.key === null) return "question";
  const name = entry.tierOf ?? entry.key;
  return isAchievementGlyph(name) ? name : FAMILY_ICON[entry.family];
}
