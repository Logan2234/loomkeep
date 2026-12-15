import { m } from "#lib/paraglide/messages.js";
import { UNDO_MS } from "#lib/ui/deferred-action.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createListenRemovals,
  listensAfter,
  type ListenedEntry,
} from "./listen-removals.svelte.js";

const FIRST = "2026-01-01T10:00:00.000Z";
const OLDEST = "2026-02-01T10:00:00.000Z";
const NEWEST = "2026-03-01T10:00:00.000Z";

// Newest relisten first, as the API sends them.
const album: ListenedEntry = {
  id: "e1",
  status: "LISTENED",
  finishedAt: FIRST,
  relistens: [
    { id: "r-new", finishedAt: NEWEST },
    { id: "r-old", finishedAt: OLDEST },
  ],
};

function setup() {
  const calls: string[] = [];
  const removals = createListenRemovals({
    removeRelisten: async (id) => void calls.push(`relisten ${id}`),
    removeFirstListen: async (entryId) => void calls.push(`first ${entryId}`),
    refresh: async () => void calls.push("refresh"),
    onError: (err) => calls.push(`error ${String(err)}`),
  });
  return { calls, removals };
}

const lastToast = () => toast.items.at(-1)!;

describe("listensAfter", () => {
  it("shows the oldest relisten as the first listen once the first is removed", () => {
    expect(
      listensAfter(album, { entryId: "e1", relistenIds: [], first: true }),
    ).toMatchObject({
      status: "LISTENED",
      finishedAt: OLDEST,
      relistens: [{ id: "r-new" }],
      promotedRelistenId: "r-old",
    });
  });

  it("shows the album back to listen once its only listen is removed", () => {
    expect(
      listensAfter(
        { ...album, relistens: [] },
        { entryId: "e1", relistenIds: [], first: true },
      ),
    ).toMatchObject({ status: "TO_LISTEN", finishedAt: null, relistens: [] });
  });

  it("ignores removals pending on another album", () => {
    expect(
      listensAfter(album, { entryId: "e2", relistenIds: [], first: true }),
    ).toMatchObject({ finishedAt: FIRST, relistens: album.relistens });
  });
});

describe("createListenRemovals", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    toast.items = [];
    vi.useRealTimers();
  });

  it("removes the promoted relisten, not the first listen twice, on a second click", async () => {
    const { calls, removals } = setup();

    removals.removeFirstListen(album);
    removals.removeFirstListen(album);

    expect(removals.apply(album)).toMatchObject({
      finishedAt: NEWEST,
      relistens: [],
    });
    await vi.advanceTimersByTimeAsync(UNDO_MS);
    expect(calls).toEqual(["relisten r-old", "first e1", "refresh"]);
  });

  it("keeps one toast for the whole batch, and its undo restores every listen", async () => {
    const { calls, removals } = setup();

    removals.removeRelisten(album, "r-new");
    removals.removeFirstListen(album);

    expect(toast.items).toHaveLength(1);
    expect(lastToast().message).toBe(
      m.music_listens_removed_toast({ count: 2 }),
    );
    toast.selectAction(lastToast().id);
    await vi.advanceTimersByTimeAsync(UNDO_MS);

    expect(removals.apply(album)).toMatchObject({
      finishedAt: FIRST,
      relistens: album.relistens,
    });
    expect(calls).toEqual([]);
  });

  it("deletes the relistens before the first listen, whatever the click order", async () => {
    const { calls, removals } = setup();

    removals.removeFirstListen(album);
    removals.removeRelisten(album, "r-new");
    await vi.advanceTimersByTimeAsync(UNDO_MS);

    expect(calls).toEqual(["relisten r-new", "first e1", "refresh"]);
  });

  it("keeps the listens hidden until the refetch lands", async () => {
    let refreshed!: () => void;
    const removals = createListenRemovals({
      removeRelisten: async () => {},
      removeFirstListen: async () => {},
      refresh: () => new Promise<void>((resolve) => (refreshed = resolve)),
      onError: () => {},
    });

    removals.removeFirstListen(album);
    await vi.advanceTimersByTimeAsync(UNDO_MS);

    expect(removals.busy).toBe(true);
    expect(removals.apply(album).finishedAt).toBe(OLDEST);
    refreshed();
    await vi.advanceTimersByTimeAsync(0);
    expect(removals.busy).toBe(false);
    expect(removals.apply(album).finishedAt).toBe(FIRST);
  });

  it("sends the pending batch at once, and waits for it, before another change", async () => {
    const { calls, removals } = setup();

    removals.removeFirstListen(album);
    await removals.settle();
    calls.push("status change");

    expect(calls).toEqual(["first e1", "refresh", "status change"]);
    expect(toast.items).toHaveLength(0);
  });

  it("refetches and shows what the server kept when a call fails", async () => {
    const calls: string[] = [];
    const removals = createListenRemovals({
      removeRelisten: async () => {
        throw new Error("gone");
      },
      removeFirstListen: async () => void calls.push("first"),
      refresh: async () => void calls.push("refresh"),
      onError: (err) => calls.push(`error ${(err as Error).message}`),
    });

    removals.removeRelisten(album, "r-new");
    removals.removeFirstListen(album);
    await removals.settle();

    expect(calls).toEqual(["error gone", "refresh"]);
    expect(removals.apply(album).finishedAt).toBe(FIRST);
  });
});
