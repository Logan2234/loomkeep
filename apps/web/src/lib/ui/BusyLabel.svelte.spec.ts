import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import BusyLabel from "./BusyLabel.svelte";

const children = createRawSnippet(() => ({ render: () => "<b>Save</b>" }));
const props = { busy: false, busyLabel: "Saving…", done: true, children };
const tick = () => document.querySelector('[data-icon="check"]');

describe("BusyLabel", () => {
  afterEach(() => applyUiVersion(false));

  it("replaces the words by what is going on in the V1", async () => {
    const { rerender } = render(BusyLabel, props);
    await rerender({ busy: true });

    expect(screen.getByText("Saving…")).toBeTruthy();
    expect(screen.queryByText("Save")).toBeNull();
  });

  it("keeps the words' room in the V2, and says what is going on", async () => {
    applyUiVersion(true);
    const { rerender } = render(BusyLabel, props);
    await rerender({ busy: true });

    expect(screen.getByText("Saving…").classList).toContain("sr-only");
    expect(screen.getByText("Save")).toBeTruthy();
  });

  it("ticks once it worked, never when it failed", async () => {
    applyUiVersion(true);
    const { rerender } = render(BusyLabel, props);
    await rerender({ busy: true });
    await rerender({ busy: false, done: false });
    expect(tick()).toBeNull();

    await rerender({ busy: true });
    await rerender({ busy: false, done: true });
    expect(tick()).not.toBeNull();
  });
});
