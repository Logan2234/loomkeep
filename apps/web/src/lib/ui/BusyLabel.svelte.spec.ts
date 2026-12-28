import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { describe, expect, it } from "vitest";
import BusyLabel from "./BusyLabel.svelte";

const children = createRawSnippet(() => ({ render: () => "<b>Save</b>" }));
const props = { busy: false, busyLabel: "Saving…", done: true, children };
const tick = () => document.querySelector('[data-icon="check"]');

describe("BusyLabel", () => {
  it("keeps the words' room, and says what is going on", async () => {
    const { rerender } = render(BusyLabel, props);
    await rerender({ busy: true });

    expect(screen.getByText("Saving…").classList).toContain("sr-only");
    expect(screen.getByText("Save")).toBeTruthy();
  });

  it("ticks once it worked, never when it failed", async () => {
    const { rerender } = render(BusyLabel, props);
    await rerender({ busy: true });
    await rerender({ busy: false, done: false });
    expect(tick()).toBeNull();

    await rerender({ busy: true });
    await rerender({ busy: false, done: true });
    expect(tick()).not.toBeNull();
  });
});
