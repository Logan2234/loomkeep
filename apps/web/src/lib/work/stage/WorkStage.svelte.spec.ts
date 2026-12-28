import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import WorkStage from "./WorkStage.svelte";

beforeEach(() => {
  const compact = layout.compact;
  onTestFinished(() => {
    layout.compact = compact;
  });
});

it.each([true, false])(
  "opens the pictures from the poster over a backdrop (phone: %s)",
  async (compact) => {
    layout.compact = compact;
    const onEnlargeCover = vi.fn();
    render(WorkStage, {
      title: "The Bear",
      backdropUrl: "/backdrop.jpg",
      coverUrl: "/poster.jpg",
      backHref: "/app/media",
      backLabel: "Video",
      onEnlargeCover,
      pills: createRawSnippet(() => ({ render: () => "<span>Series</span>" })),
    });

    const poster = screen.getByRole("button", {
      name: m.media_enlarge_poster(),
    });
    // Where the tapped card lands.
    expect(poster.hasAttribute("data-detail-poster")).toBe(true);
    await userEvent.click(poster);
    expect(onEnlargeCover).toHaveBeenCalledOnce();
  },
);
