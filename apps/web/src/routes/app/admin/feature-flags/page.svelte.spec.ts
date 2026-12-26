import { m } from "#lib/paraglide/messages.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { expect, it, vi } from "vitest";
import FeatureFlagsPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

it("says there is no flag", () => {
  renderWithQuery(FeatureFlagsPage, {});

  expect(screen.getByText(m.admin_flags_empty())).toBeTruthy();
});
