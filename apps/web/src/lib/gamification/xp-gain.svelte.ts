import { prefersReducedMotion } from "#lib/ui/motion.js";

export interface XpGained {
  xp: number;
  at: number;
}

/**
 * The XP earned while a page is open (an episode marked from a shelf), for
 * XpGain to float up: the first load and a loss say nothing.
 */
export function useXpGain(xp: () => number | null) {
  const reduced = prefersReducedMotion();
  let last: number | null = null;
  let current = $state<XpGained | null>(null);

  $effect(() => {
    const now = xp();
    if (now === null) return;

    if (last !== null && now > last && !reduced) {
      current = { xp: now - last, at: Date.now() };
    }

    last = now;
  });

  return {
    get current(): XpGained | null {
      return current;
    },
  };
}
