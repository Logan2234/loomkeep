import type { MediaDetailEpisodeDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EpisodeTab } from "./episodes";
import GoToEpisode from "./GoToEpisode.svelte";

const episode = (number: number): MediaDetailEpisodeDto =>
  ({
    id: `e${number}`,
    number,
    title: `Title ${number}`,
    airDate: number <= 150 ? "2020-01-01" : "2030-01-01",
    seen: number < 73,
  }) as MediaDetailEpisodeDto;

const slice = (from: number): EpisodeTab => ({
  key: `${from}`,
  seasonNumber: 1,
  range: { from, to: from + 99 },
  episodes: Array.from({ length: 100 }, (_, i) => episode(from + i)),
});

describe("GoToEpisode", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  it("opens on the episode to watch, shows what it finds and goes there", async () => {
    const user = userEvent.setup();
    const onGo = vi.fn();
    renderWithQuery(GoToEpisode, {
      tabs: [slice(1), slice(101)],
      now: new Date("2026-12-27"),
      title: (tab: EpisodeTab) => tab.key,
      onGo,
      onClose: vi.fn(),
    });
    const field = screen.getByRole<HTMLInputElement>("spinbutton");
    expect(field.value).toBe("73");
    expect(screen.getByText("Title 73")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: m.media_goto_more() }));
    expect(screen.getByText("Title 74")).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: m.media_goto_latest() }),
    );
    expect(field.value).toBe("150");

    await user.clear(field);
    await user.type(field, "999");
    expect(screen.getByText(m.media_goto_not_found())).toBeTruthy();

    await user.clear(field);
    await user.type(field, "12{Enter}");
    expect(onGo).toHaveBeenCalledWith(12);
  });
});
