import EntryTrackingProbe from "#lib/test/EntryTrackingProbe.svelte";
import { renderWithQuery } from "#lib/test/render.js";
import { settleDeferred } from "#lib/ui/deferred-action.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { flushSync } from "svelte";
import { describe, expect, it, vi } from "vitest";

function renderProbe() {
  const props = {
    entry: { id: "e1" },
    remove: vi.fn(() => Promise.resolve()),
    upsert: vi.fn(() => Promise.resolve()),
  };
  renderWithQuery(EntryTrackingProbe, props);
  return { props, user: userEvent.setup() };
}

describe("createEntryTrackingMutations, removing an entry", () => {
  it("shows the work untracked at once and removes the entry once the toast leaves", async () => {
    const { props, user } = renderProbe();

    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByText("Untracked")).toBeTruthy();
    expect(props.remove).not.toHaveBeenCalled();

    toast.dismiss(toast.items.at(-1)!.id);

    await waitFor(() => expect(props.remove).toHaveBeenCalledWith("e1"));
  });

  it("removes the entry before it is tracked again from elsewhere", async () => {
    const { props, user } = renderProbe();
    const sent: string[] = [];
    props.remove.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      sent.push("remove");
    });

    await user.click(screen.getByRole("button", { name: "Remove" }));
    await settleDeferred("library");
    sent.push("add");

    expect(sent).toEqual(["remove", "add"]);
  });

  it("keeps the entry, whole, on undo", async () => {
    const { props, user } = renderProbe();

    await user.click(screen.getByRole("button", { name: "Remove" }));
    toast.selectAction(toast.items.at(-1)!.id);

    expect(await screen.findByText("Tracked")).toBeTruthy();
    expect(props.remove).not.toHaveBeenCalled();
  });

  it("never removes an entry tracked again before the toast left", async () => {
    const { props, user } = renderProbe();

    await user.click(screen.getByRole("button", { name: "Remove" }));
    const undo = toast.items.at(-1)!.id;
    await user.click(screen.getByRole("button", { name: "Add" }));

    expect(toast.items.map((item) => item.id)).not.toContain(undo);
    expect(await screen.findByText("Tracked")).toBeTruthy();
    await waitFor(() => expect(props.upsert).toHaveBeenCalled());
    expect(props.remove).not.toHaveBeenCalled();
  });

  it("keeps an entry another change claims before the toast left (MUS-70's scan offer)", async () => {
    const { props, user } = renderProbe();

    await user.click(screen.getByRole("button", { name: "Remove" }));
    const undo = toast.items.at(-1)!.id;
    await user.click(screen.getByRole("button", { name: "Keep" }));

    expect(toast.items.map((item) => item.id)).not.toContain(undo);
    expect(screen.getByText("Tracked")).toBeTruthy();
    expect(props.remove).not.toHaveBeenCalled();
  });

  it("leaves another work's removal alone when this one is added", async () => {
    const user = userEvent.setup();
    const props = $state({
      entry: { id: "e1" } as { id: string } | null,
      work: "album-a",
      remove: vi.fn(() => Promise.resolve()),
      upsert: vi.fn(() => Promise.resolve()),
    });
    renderWithQuery(EntryTrackingProbe, props);

    await user.click(screen.getByRole("button", { name: "Remove" }));
    const undo = toast.items.at(-1)!.id;
    props.work = "album-b";
    props.entry = null;
    flushSync();
    await user.click(screen.getByRole("button", { name: "Add" }));

    expect(toast.items.map((item) => item.id)).toContain(undo);
    toast.dismiss(undo);
    await waitFor(() => expect(props.remove).toHaveBeenCalledWith("e1"));
  });

  it("adds an entry back only once its removal already sent has settled", async () => {
    let removed!: () => void;
    const { props, user } = renderProbe();
    props.remove.mockImplementation(
      () => new Promise<void>((resolve) => (removed = resolve)),
    );

    await user.click(screen.getByRole("button", { name: "Remove" }));
    toast.dismiss(toast.items.at(-1)!.id);
    await waitFor(() => expect(props.remove).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "Add" }));

    expect(props.upsert).not.toHaveBeenCalled();
    removed();
    await waitFor(() => expect(props.upsert).toHaveBeenCalled());
  });
});

describe("createEntryTrackingMutations, removing entries of two works", () => {
  async function removeFromBothWorks() {
    const user = userEvent.setup();
    const removals = new Map<string, () => void>();
    const props = $state({
      entry: { id: "e1" },
      work: "album-a",
      remove: vi.fn(
        (id: string) =>
          new Promise<void>((resolve) => removals.set(id, resolve)),
      ),
      upsert: vi.fn(() => Promise.resolve()),
    });

    const visit = (work: string, id: string) => {
      props.work = work;
      props.entry = { id };
      flushSync();
    };

    renderWithQuery(EntryTrackingProbe, props);

    await user.click(screen.getByRole("button", { name: "Remove" }));
    const undoA = toast.items.at(-1)!.id;
    visit("album-b", "e2");
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const undoB = toast.items.at(-1)!.id;

    return { props, user, removals, visit, undoA, undoB };
  }

  it("still shows the first work untracked on coming back to it", async () => {
    const { visit, undoB } = await removeFromBothWorks();

    toast.selectAction(undoB);
    expect(await screen.findByText("Tracked")).toBeTruthy();
    visit("album-a", "e1");

    expect(screen.getByText("Untracked")).toBeTruthy();
  });

  it("cancels the first work's removal when it is added back", async () => {
    const { props, user, visit, undoA, undoB } = await removeFromBothWorks();

    visit("album-a", "e1");
    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(props.upsert).toHaveBeenCalled());
    const shown = toast.items.map((item) => item.id);
    expect(shown).not.toContain(undoA);
    expect(shown).toContain(undoB);
    expect(props.remove).not.toHaveBeenCalled();
  });

  it("waits for the first work's removal already sent before adding it back", async () => {
    const { props, user, removals, visit, undoA, undoB } =
      await removeFromBothWorks();

    toast.dismiss(undoA);
    toast.dismiss(undoB);
    await waitFor(() => expect(props.remove).toHaveBeenCalledTimes(2));
    visit("album-a", "e1");
    await user.click(screen.getByRole("button", { name: "Add" }));

    removals.get("e2")!();
    await new Promise((resolve) => setTimeout(resolve));
    expect(props.upsert).not.toHaveBeenCalled();
    removals.get("e1")!();
    await waitFor(() => expect(props.upsert).toHaveBeenCalled());
  });
});
