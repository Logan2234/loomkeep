import EntryTrackingProbe from "#lib/test/EntryTrackingProbe.svelte";
import { renderWithQuery } from "#lib/test/render.js";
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
