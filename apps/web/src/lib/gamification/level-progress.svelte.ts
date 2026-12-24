import { getMyProgression } from "#lib/api/client.js";
import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { levelProgress, xpForLevel } from "@loomkeep/shared/rules";

/**
 * The member's level and how far they are into it. One cache entry for the
 * home, the menu, the level-up bubble and the profile.
 */
export function useLevelProgress(enabled: () => boolean) {
  const query = createApiQuery(() => ({
    key: keys.gamification.progression(),
    fetch: getMyProgression,
    enabled: enabled(),
  }));
  const xp = $derived(query.data?.xp ?? null);
  const progress = $derived(xp === null ? null : levelProgress(xp));
  // XP between the current level and the next.
  const span = $derived(
    progress ? xpForLevel(progress.level + 1) - xpForLevel(progress.level) : 0,
  );

  return {
    get loading() {
      return query.loading;
    },
    get xp() {
      return xp;
    },
    get progress() {
      return progress;
    },
    get span() {
      return span;
    },
    /** 0 to 1. */
    get share() {
      return progress && span > 0 ? progress.xpInLevel / span : 0;
    },
  };
}
