import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import TrackingBlock from "./TrackingBlock.svelte";

beforeEach(() => {
  auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
});

afterEach(() => {
  auth.user = null;
});

it("shows the note formatted, its headings under the block's own", () => {
  renderWithQuery(TrackingBlock, {
    note: "# Saison 2\n**Mieux** que S01E03",
    seriesHref: "/app/media/series/95396",
    children: createRawSnippet(() => ({ render: () => "<p>fields</p>" })),
  });

  expect(
    screen.getByRole("heading", { level: 3, name: "Saison 2" }),
  ).toBeTruthy();
  expect(screen.getByText("Mieux").closest("strong")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "S01E03" }).getAttribute("href"),
  ).toBe("/app/media/series/95396#s1e3");
});
