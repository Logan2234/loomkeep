/**
 * Shows that a strip scrolls sideways: marks the sides it goes on past
 * (`data-more-start`, `data-more-end`, faded in app.css) and opens it on its
 * selected item. For phones and tablets: a computer keeps its plain strip.
 *
 * `current` is only there to run again when the selection changes.
 */
export function scrollHint(node: HTMLElement, _current?: unknown) {
  const small = window.matchMedia("(width < 64rem)");

  function mark() {
    const end = node.scrollWidth - node.clientWidth;
    node.toggleAttribute(
      "data-more-start",
      small.matches && node.scrollLeft > 1,
    );
    node.toggleAttribute(
      "data-more-end",
      small.matches && node.scrollLeft < end - 1,
    );
  }

  function reveal() {
    const item = node.querySelector(
      '[aria-selected="true"], [aria-current="page"]',
    );

    if (item && small.matches && node.scrollWidth > node.clientWidth) {
      const strip = node.getBoundingClientRect();
      const { left, width } = item.getBoundingClientRect();
      node.scrollLeft += left + width / 2 - (strip.left + strip.width / 2);
    }

    mark();
  }

  // Its own size, and its items': labels widen once the font is in.
  const resized = new ResizeObserver(reveal);

  const observe = () => {
    resized.disconnect();
    resized.observe(node);
    for (const child of node.children) resized.observe(child);
  };

  const changed = new MutationObserver(observe);

  observe();
  changed.observe(node, { childList: true });
  node.addEventListener("scroll", mark, { passive: true });
  reveal();

  return {
    // The strip has already been redrawn with the new selection.
    update: reveal,
    destroy() {
      resized.disconnect();
      changed.disconnect();
      node.removeEventListener("scroll", mark);
    },
  };
}
