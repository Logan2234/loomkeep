import { m } from "#lib/paraglide/messages.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deferUndoable, UNDO_MS } from "./deferred-action.js";
import { toast } from "./toast-store.svelte.js";

function setup() {
  const calls: string[] = [];
  deferUndoable({
    message: "Removed",
    hide: () => calls.push("hide"),
    restore: () => calls.push("restore"),
    commit: () => calls.push("commit"),
  });
  return calls;
}

describe("deferUndoable", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("hides at once and calls the API only once the toast leaves", () => {
    const calls = setup();
    expect(calls).toEqual(["hide"]);

    vi.advanceTimersByTime(UNDO_MS - 1);
    expect(calls).toEqual(["hide"]);
    vi.advanceTimersByTime(1);

    expect(calls).toEqual(["hide", "commit"]);
  });

  it("never calls the API when undone", () => {
    const calls = setup();
    const undo = toast.items.at(-1)!;
    expect(undo.actions[0]!.label).toBe(m.common_undo());

    toast.selectAction(undo.id);
    vi.advanceTimersByTime(UNDO_MS);

    expect(calls).toEqual(["hide", "restore"]);
  });

  it("calls the API at once when the toast is closed early", () => {
    const calls = setup();

    toast.dismiss(toast.items.at(-1)!.id);

    expect(calls).toEqual(["hide", "commit"]);
  });

  it("calls the API at once when flushed, and only once", () => {
    const calls: string[] = [];
    const deferred = deferUndoable({
      message: "Removed",
      hide: () => calls.push("hide"),
      restore: () => calls.push("restore"),
      commit: () => calls.push("commit"),
    });

    deferred.flush();
    vi.advanceTimersByTime(UNDO_MS);

    expect(calls).toEqual(["hide", "commit"]);
  });
});
