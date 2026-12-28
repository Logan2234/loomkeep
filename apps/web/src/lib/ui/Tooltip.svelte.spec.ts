import { render, screen, waitFor } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import Tooltip from "./Tooltip.svelte";

const trigger = createRawSnippet(() => ({
  render: () => `<button type="button">Share</button>`,
}));

function renderTooltip(text = "Copy the link") {
  render(Tooltip, { props: { text, children: trigger } });
  return screen.getByRole("button", { name: "Share" });
}

// The test setup turns on the app's reduced-motion preference
// (a11y-reduce-motion), which every transition is expected to honour.
describe("Tooltip", () => {
  afterEach(() => vi.restoreAllMocks());

  it("describes its trigger while it has focus", async () => {
    const share = renderTooltip();

    share.focus();

    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.textContent?.trim()).toBe("Copy the link");
    expect(share.getAttribute("aria-describedby")).toBe(tooltip.id);
  });

  it("appears and leaves without animating under reduced motion", async () => {
    const share = renderTooltip();

    share.focus();
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.getAnimations()).toEqual([]);

    share.blur();
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });

  it("preserves deliberate line breaks in supporting details", async () => {
    const share = renderTooltip(
      "Steam remains authoritative.\nLast sync: today",
    );

    share.focus();

    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip.classList.contains("whitespace-pre-line")).toBe(true);
    expect(tooltip.textContent).toContain("\nLast sync: today");
  });

  it("is placed on its full size, not on the one it grows from", async () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
    // What the opening `scale(0.9)` makes of it.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return this.getAttribute("role") === "tooltip"
          ? new DOMRect(0, 0, 180, 36)
          : new DOMRect(400, 300, 100, 20);
      },
    );
    const share = renderTooltip();

    share.focus();

    const tooltip = await screen.findByRole("tooltip");
    await waitFor(() => expect(tooltip.style.left).toBe("350px"));
    expect(tooltip.style.top).toBe("252px");
  });

  it("leaves the plain arrow over what only holds a hint", () => {
    render(Tooltip, {
      props: {
        text: "Copy the link",
        children: createRawSnippet(() => ({
          render: () => `<span>Game 2</span>`,
        })),
      },
    });

    expect(screen.getByRole("button", { name: "Game 2" }).classList).toContain(
      "cursor-default",
    );
  });
});
