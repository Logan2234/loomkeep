import { getMyProgression } from "#lib/api/gamification.js";
import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { levelProgress } from "@loomkeep/shared/rules";

/** The signed-in account's XP and level. */
export function useMyLevel() {
  const shown = $derived(!!auth.user && appConfig.gamificationEnabled);
  const query = createApiQuery(() => ({
    key: keys.gamification.progression(),
    fetch: getMyProgression,
    enabled: shown,
  }));

  const xp = $derived(shown ? (query.data?.xp ?? null) : null);

  return {
    get xp(): number | null {
      return xp;
    },
    get level(): number | null {
      return xp === null ? null : levelProgress(xp).level;
    },
  };
}
