import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import WindowShowcase from "./WindowShowcase.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const network = vi.fn(async () => Response.json({}));
beforeEach(() => vi.stubGlobal("fetch", network));
afterEach(() => vi.unstubAllGlobals());

it("opens a window with its example, sends nothing, and closes it", async () => {
  const user = userEvent.setup();
  renderWithQuery(WindowShowcase, { matches: () => true });

  await user.click(
    screen.getByRole("button", { name: "ReadingGoalEditModal" }),
  );
  await screen.findByRole("dialog");
  await user.click(screen.getByRole("button", { name: m.common_save() }));
  expect(await screen.findByText(m.apierr_status_400())).toBeTruthy();

  await user.click(screen.getByRole("button", { name: m.common_close() }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(network).not.toHaveBeenCalled();
});
