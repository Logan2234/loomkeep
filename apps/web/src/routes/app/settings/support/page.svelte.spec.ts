import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import SupportPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

afterEach(() => applyUiVersion(false));

it("puts Ko-fi first, the others after it, and copies Loomkeep's address", async () => {
  applyUiVersion(true);
  visit("/app/settings/support");
  const user = userEvent.setup();
  const writeText = vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue(undefined);
  renderWithQuery(SupportPage, {});

  const gifts = screen
    .getAllByRole("link")
    .map((link) => link.id || link.parentElement!.id)
    .filter((id) => id.startsWith("support-"));
  expect(gifts).toEqual([
    "support-kofi",
    "support-bmc",
    "support-liberapay",
    "support-github",
  ]);

  await user.click(
    screen.getByRole("button", {
      name: new RegExp(m.settings_support_free_share()),
    }),
  );
  expect(writeText).toHaveBeenCalledWith("https://loomkeep.app");
});
