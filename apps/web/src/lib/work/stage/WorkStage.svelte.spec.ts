import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { fireEvent, render, screen } from "@testing-library/svelte";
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

it("keeps a square cover's place when there is none, or it can't load", async () => {
  layout.compact = true;
  const stage = (coverUrl: string | null) =>
    render(WorkStage, {
      title: "Radiolab",
      backdropUrl: null,
      coverUrl,
      square: true,
      backHref: "/app/podcasts",
      backLabel: "Podcasts",
      onEnlargeCover: vi.fn(),
      pills: createRawSnippet(() => ({ render: () => "<span>Podcast</span>" })),
    });
  const place = (container: HTMLElement) =>
    container.querySelector(".stage-poster [data-work-poster]");

  const none = stage(null);
  expect(place(none.container)).not.toBeNull();
  expect(none.container.querySelector("img")).toBeNull();
  // Nothing to enlarge.
  expect(screen.queryByRole("button")).toBeNull();
  none.unmount();

  const broken = stage("/gone.jpg");
  await fireEvent.error(place(broken.container)!.querySelector("img")!);
  expect(place(broken.container)!.querySelector("img")).toBeNull();
});
