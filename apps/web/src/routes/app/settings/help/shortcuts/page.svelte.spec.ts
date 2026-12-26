import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ShortcutsPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const row = (label: string) => screen.getByText(label).closest("div")!;
const isLit = (label: string) => !!row(label).querySelector("kbd.bg-btn");

describe("Keyboard shortcuts, V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  it("gives each key its cap, and one line to a pair", () => {
    renderWithQuery(ShortcutsPage, {});

    const range = row(m.settings_shortcuts_library_range());
    expect(
      [...range.querySelectorAll("kbd")].map((key) => key.textContent?.trim()),
    ).toEqual(["⇧", "X"]);
    expect(
      row(m.settings_shortcuts_viewer_move()).querySelectorAll("kbd"),
    ).toHaveLength(2);
  });

  it("lights the line of the shortcut pressed, and no other", async () => {
    renderWithQuery(ShortcutsPage, {});

    await fireEvent.keyDown(window, { key: "X", shiftKey: true });
    expect(isLit(m.settings_shortcuts_library_range())).toBe(true);
    expect(isLit(m.settings_shortcuts_library_select())).toBe(false);

    await fireEvent.keyDown(window, { key: "x" });
    expect(isLit(m.settings_shortcuts_library_range())).toBe(false);
    expect(isLit(m.settings_shortcuts_library_select())).toBe(true);
  });
});
