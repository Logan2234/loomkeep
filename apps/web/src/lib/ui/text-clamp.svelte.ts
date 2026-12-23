import { prefersReducedMotion } from "#lib/ui/motion.js";
import { tick } from "svelte";

const RESIZE: KeyframeAnimationOptions = {
  duration: 260,
  easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
};

/**
 * A paragraph clamped to a few lines that unfolds: whether it overflows, and
 * the height animated between both states. Bind its element to `el`; the
 * clamp itself is the component's to style.
 */
export class TextClamp {
  el = $state<HTMLParagraphElement>();
  expanded = $state(false);
  overflowing = $state(false);
  readonly #lines: () => number;
  #resizing = false;

  constructor(
    text: () => string | null,
    options: {
      lines: () => number;
      /** Starts unfolded, once the text turns out to need it. */
      unfold?: boolean;
    },
  ) {
    this.#lines = options.lines;
    let unfold = options.unfold ?? false;

    $effect(() => {
      void text();
      if (!this.el || this.expanded) return;
      this.overflowing = this.el.scrollHeight > this.el.clientHeight + 1;
      if (this.overflowing && unfold) this.expanded = true;
      unfold = false;
    });
  }

  // line-clamp can't be transitioned: the height is animated explicitly,
  // and the clamp (with its ellipsis) only comes back once collapsed.
  toggle = async (): Promise<void> => {
    const el = this.el;
    if (!el || this.#resizing) return;

    if (prefersReducedMotion()) {
      this.expanded = !this.expanded;
      return;
    }

    const from = el.offsetHeight;
    this.#resizing = true;

    if (this.expanded) {
      const collapse = el.animate(
        [{ height: `${from}px` }, { height: `${this.#clampedHeight(el)}px` }],
        { ...RESIZE, fill: "forwards" },
      );
      await collapse.finished;
      this.expanded = false;
      await tick();
      collapse.cancel();
    } else {
      this.expanded = true;
      await tick();
      await el.animate(
        [{ height: `${from}px` }, { height: `${el.scrollHeight}px` }],
        RESIZE,
      ).finished;
    }

    this.#resizing = false;
  };

  #clampedHeight(el: HTMLElement): number {
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
    return Math.round(lineHeight * this.#lines());
  }
}
