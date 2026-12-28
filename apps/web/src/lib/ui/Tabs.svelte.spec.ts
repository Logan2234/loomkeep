import { layout } from "#lib/shell/layout.svelte.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TabPanels from "./TabPanels.svelte";
import Tabs from "./Tabs.svelte";

it("keeps unavailable tabs visible without allowing selection", async () => {
  const onSelect = vi.fn();
  render(Tabs, {
    props: {
      label: "Domains",
      tabs: [
        { value: "media", label: "Media" },
        { value: "podcasts", label: "Podcasts · Coming soon", disabled: true },
      ],
      current: "media",
      onSelect,
    },
  });

  const unavailable = screen.getByRole<HTMLButtonElement>("tab", {
    name: "Podcasts · Coming soon",
  });
  expect(unavailable.disabled).toBe(true);

  await userEvent.setup().click(unavailable);
  expect(onSelect).not.toHaveBeenCalled();
});

describe("changing tab on a phone", () => {
  beforeEach(() => {
    document.documentElement.classList.remove("a11y-reduce-motion");
    layout.compact = true;
  });

  afterEach(() => {
    document.documentElement.classList.add("a11y-reduce-motion");
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("slides the content in without ever hiding it", async () => {
    const props = {
      label: "Domains",
      tabs: [
        { value: "media", label: "Media" },
        { value: "games", label: "Games" },
      ],
      current: "media",
      onSelect: vi.fn(),
    };
    const { container, rerender } = render(Tabs, { props });
    const content = container.appendChild(document.createElement("div"));
    const animate = vi.fn();
    content.animate = animate;

    await rerender({ ...props, current: "games" });

    expect(animate).toHaveBeenCalledOnce();

    for (const frame of animate.mock.calls[0][0]) {
      expect(frame).not.toHaveProperty("opacity");
    }
  });

  // Both would show the new content: two fades of the same thing are a blink.
  it("never shows two panels at once", async () => {
    const children = createRawSnippet(() => ({ render: () => "<p>List</p>" }));
    const { container, rerender } = render(TabPanels, {
      props: { current: "media", idPrefix: "kind", children },
    });

    await rerender({ current: "games", idPrefix: "kind", children });

    expect(
      [...container.querySelectorAll("[role=tabpanel]")].map(({ id }) => id),
    ).toEqual(["kind-games-panel"]);
  });
});
