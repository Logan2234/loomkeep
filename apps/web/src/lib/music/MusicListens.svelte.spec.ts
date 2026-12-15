import { m } from "#lib/paraglide/messages.js";
import { formatDate } from "#lib/ui/format.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MusicListens from "./MusicListens.svelte";

function setup(entry: {
  status: "TO_LISTEN" | "LISTENING" | "LISTENED" | "DROPPED";
  finishedAt: string | null;
  relistens: { id: string; finishedAt: string }[];
}) {
  const handlers = {
    onListened: vi.fn(),
    onListening: vi.fn(),
    onRelisten: vi.fn(),
    onRemoveRelisten: vi.fn(),
    onRemoveFirstListen: vi.fn(),
  };
  render(MusicListens, { props: { entry, saving: false, ...handlers } });
  return handlers;
}

describe("MusicListens", () => {
  it("offers a first listen, or listening, to an album still ahead", async () => {
    const { onListened, onListening } = setup({
      status: "TO_LISTEN",
      finishedAt: null,
      relistens: [],
    });

    expect(screen.getByText(m.music_listens_hint())).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: m.music_start_listening() }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: m.music_mark_listened() }),
    );
    expect(onListening).toHaveBeenCalledOnce();
    expect(onListened).toHaveBeenCalledOnce();
  });

  it("lists the first listen then each relisten, and logs another", async () => {
    const { onRelisten, onRemoveRelisten } = setup({
      status: "LISTENED",
      finishedAt: "2026-03-01T20:00:00.000Z",
      relistens: [{ id: "r1", finishedAt: "2026-11-02T20:00:00.000Z" }],
    });

    expect(screen.getByText(m.music_first_listen())).toBeTruthy();
    expect(
      screen.getByText(formatDate("2026-11-02T20:00:00.000Z")),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: m.music_mark_listened() }),
    ).toBeNull();

    await userEvent.click(
      screen.getByRole("button", { name: m.music_add_relisten() }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: m.music_delete_relisten() }),
    );
    expect(onRelisten).toHaveBeenCalledOnce();
    expect(onRemoveRelisten).toHaveBeenCalledExactlyOnceWith("r1");
  });

  it("removes the first listen too", async () => {
    const { onRemoveFirstListen } = setup({
      status: "LISTENED",
      finishedAt: "2026-03-01T20:00:00.000Z",
      relistens: [],
    });

    await userEvent.click(
      screen.getByRole("button", { name: m.music_delete_first_listen() }),
    );
    expect(onRemoveFirstListen).toHaveBeenCalledOnce();
  });
});
