import type { GameAddonKind } from "@loomkeep/shared/contracts";

/** Up to this many add-ons show unfolded; past it, only the expansions. */
export const ADDONS_SHOWN = 5;

/**
 * The add-ons shown at first, and those behind "see more": a long list keeps
 * its expansions in view (Witcher 3's two expansions over its sixteen free
 * DLCs), or its first few when it has none.
 */
export function splitAddons<T extends { kind: GameAddonKind }>(
  addons: T[],
): { shown: T[]; folded: T[] } {
  if (addons.length <= ADDONS_SHOWN) return { shown: addons, folded: [] };
  const expansions = addons.filter((a) => a.kind === "EXPANSION");
  const shown =
    expansions.length > 0 ? expansions : addons.slice(0, ADDONS_SHOWN);
  return { shown, folded: addons.filter((a) => !shown.includes(a)) };
}

/** A pack (skins, items) is owned, never finished (CRE-10). */
export const canFinish = (kind: GameAddonKind): boolean => kind !== "PACK";
