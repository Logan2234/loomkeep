import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import WidgetCatalogModal from "./WidgetCatalogModal.svelte";
import { HOME_WIDGETS } from "./widgets.js";

beforeEach(() => {
  applyUiVersion(true);
  auth.user = { enabledDomains: ["MEDIA", "GAMES"] } as unknown as UserDto;
});
afterEach(() => {
  applyUiVersion(false);
  auth.user = null;
});

it("lists what can still be added before what is on the page", async () => {
  const onpick = vi.fn();
  render(WidgetCatalogModal, {
    placed: new Set(["toWatch"] as const),
    onpick,
    onclose: vi.fn(),
  });

  const tile = (type: "toWatch" | "gamesPlaying") =>
    screen
      .getByText(HOME_WIDGETS[type].title())
      .closest<HTMLButtonElement>("button")!;
  const placed = tile("toWatch");
  const free = tile("gamesPlaying");

  expect(placed.disabled).toBe(true);
  expect(placed.textContent).toContain(m.home_editor_already_added());
  expect(
    free.compareDocumentPosition(placed) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();

  await userEvent.click(free);
  expect(onpick).toHaveBeenCalledWith("gamesPlaying");
});
