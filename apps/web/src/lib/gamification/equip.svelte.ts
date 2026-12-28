import { equipAchievement, unequipAchievement } from "#lib/api/gamification.js";
import type { AchievementDto } from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { auth } from "#lib/auth/auth.svelte.js";

/** Puts an achievement on the profile, or takes it off. */
export function createEquip() {
  const equipMut = createApiMutation<string, string[]>(() => ({
    mutate: (key) => equipAchievement(key),
    invalidates: invalidate.achievements(auth.user?.username ?? ""),
    errorToast: true,
  }));

  const unequipMut = createApiMutation<string, string[]>(() => ({
    mutate: (key) => unequipAchievement(key),
    invalidates: invalidate.achievements(auth.user?.username ?? ""),
    errorToast: true,
  }));

  return {
    toggle(entry: AchievementDto) {
      if (!entry.key) return;
      if (entry.equipped) unequipMut.mutate(entry.key);
      else equipMut.mutate(entry.key);
    },
    busy(key: string | null) {
      return (
        (equipMut.loading && equipMut.variables === key) ||
        (unequipMut.loading && unequipMut.variables === key)
      );
    },
  };
}
