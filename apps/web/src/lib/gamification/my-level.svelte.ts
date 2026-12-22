import { getMyProgression } from "#lib/api/gamification.js";
import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { isUiV2 } from "#lib/shell/ui-version.js";
import { levelProgress } from "@loomkeep/shared/rules";

/** The signed-in account's level, as the V2 menus write it under the name. */
export function useMyLevel() {
  const shown = $derived(
    isUiV2() && !!auth.user && appConfig.gamificationEnabled,
  );
  const query = createApiQuery(() => ({
    key: keys.gamification.progression(),
    fetch: getMyProgression,
    enabled: shown,
  }));

  return {
    get level(): number | null {
      const xp = shown ? (query.data?.xp ?? null) : null;
      return xp === null ? null : levelProgress(xp).level;
    },
  };
}
