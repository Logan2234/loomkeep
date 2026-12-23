/**
 * The colour the home page glows with: the featured poster's, null while
 * nothing is featured. The block that features a work sets it, the page draws
 * the light behind everything.
 */
export const homeGlow = $state<{ tint: string | null }>({ tint: null });
