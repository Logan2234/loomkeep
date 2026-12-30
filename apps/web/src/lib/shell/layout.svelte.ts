import { browser } from "$app/env";

/**
 * Which of the two navigation shells is mounted (Svelte 5 runes).
 *
 * Two reasons this is a rune rather than a `md:` CSS toggle:
 *
 * - The choice can't be made on width alone. The desktop rail assumes a tall
 *   column; every phone in landscape clears the `md` width threshold (844px
 *   on an iPhone 14, 892 on a Pixel 8) while leaving under 430px of height,
 *   which shows four of ten destinations in a scroller with no visible
 *   scrollbar. The compact shell — bottom bar plus MenuSheet — is built for
 *   those heights.
 * - Rendering both shells and hiding one in CSS duplicated every `id` on the
 *   page, so `#section` links and `aria-describedby` resolved against the
 *   hidden copy instead of the visible one.
 *
 * Content breakpoints stay on width (`sm:`/`md:` grids are right to react to
 * a wide landscape viewport) — only the shell reads this.
 */
const COMPACT_QUERY = "(max-width: 767px), (max-height: 599px)";

/**
 * Below this, an open menu (15rem) leaves a page less than an upright tablet
 * with its menu folded has: too little for two columns.
 */
const CROWDED_QUERY = "(width < 59rem)";

class LayoutState {
  /** True while the compact (mobile) shell should be mounted. */
  compact = $state(true);

  /** The desktop menu is unfolded. */
  menuOpen = $state(false);

  #crowded = $state(false);

  /** A page's columns go one under the other. */
  oneColumn = $derived(this.compact || (this.menuOpen && this.#crowded));

  /**
   * Side panels currently open. The feedback launcher hides while one is,
   * since it sits at the browser's maximum z-index and no panel can cover it.
   */
  openSidePanels = $state(0);

  init(): void {
    if (!browser) return;

    const query = window.matchMedia(COMPACT_QUERY);
    this.compact = query.matches;
    query.addEventListener("change", (event) => {
      this.compact = event.matches;
    });

    const crowded = window.matchMedia(CROWDED_QUERY);
    this.#crowded = crowded.matches;
    crowded.addEventListener("change", (event) => {
      this.#crowded = event.matches;
    });
  }
}

export const layout = new LayoutState();
