import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scrollHint } from "./scroll-hint";

const STRIP = 300;

/** A strip of three 200px items, seen through 300px. */
function strip(selected: number): HTMLElement {
  const node = document.createElement("div");
  Object.defineProperties(node, {
    clientWidth: { value: STRIP },
    scrollWidth: { value: 600 },
  });
  let scrollLeft = 0;
  Object.defineProperty(node, "scrollLeft", {
    get: () => scrollLeft,
    set: (value: number) => (scrollLeft = Math.min(300, Math.max(0, value))),
  });
  node.getBoundingClientRect = () => new DOMRect(0, 0, STRIP, 40);

  for (let i = 0; i < 3; i++) {
    const item = document.createElement("button");
    item.setAttribute("aria-selected", String(i === selected));
    item.getBoundingClientRect = () =>
      new DOMRect(i * 200 - scrollLeft, 0, 200, 40);
    node.append(item);
  }

  return node;
}

const hints = (node: HTMLElement) => ({
  start: node.hasAttribute("data-more-start"),
  end: node.hasAttribute("data-more-end"),
});

function screenIs(small: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches: small }));
}

describe("scrollHint", () => {
  beforeEach(() => screenIs(true));
  afterEach(() => vi.unstubAllGlobals());

  it("marks the side the strip goes on", () => {
    const node = strip(0);
    scrollHint(node);
    expect(hints(node)).toEqual({ start: false, end: true });

    node.scrollLeft = 100;
    node.dispatchEvent(new Event("scroll"));
    expect(hints(node)).toEqual({ start: true, end: true });
  });

  it("opens on the selected item", () => {
    const node = strip(2);
    scrollHint(node);
    expect(node.scrollLeft).toBe(300);
    expect(hints(node)).toEqual({ start: true, end: false });
  });

  it("leaves a computer's strip alone", () => {
    screenIs(false);
    const node = strip(2);
    scrollHint(node);
    expect(node.scrollLeft).toBe(0);
    expect(hints(node)).toEqual({ start: false, end: false });
  });
});
