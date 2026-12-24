import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import ProgrammeBoardDesktop from "#lib/ee/nav/ProgrammeBoardDesktop.svelte";
import ProjectorDockDesktop from "#lib/ee/nav/ProjectorDockDesktop.svelte";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { createRawSnippet } from "svelte";
import { expect, it, vi } from "vitest";
import DesktopSidebar from "./sidebars/DesktopSidebar.svelte";
import MobileLayout from "./sidebars/MobileLayout.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", async () => ({
  ...(await import("#lib/test/navigation.svelte.js")),
  afterNavigate: vi.fn(),
  onNavigate: vi.fn(),
}));

// Above the whole app, it pushed the navigation down and covered its top.
it.each([
  ["sidebar", DesktopSidebar],
  ["dock", ProjectorDockDesktop],
  ["board", ProgrammeBoardDesktop],
  ["phone", MobileLayout],
])("keeps the announcement over the page, not the %s", async (_, Layout) => {
  visit("/app");
  auth.user = {
    username: "logan",
    displayName: "Logan",
    enabledDomains: ["BOOKS"],
  } as UserDto;
  server.use(
    http.get(apiUrl("/announcement"), () =>
      HttpResponse.json({
        announcement: {
          template: "custom",
          severity: "info",
          placement: "all",
          dismissible: true,
          startsAt: null,
          endsAt: null,
          maintenanceStart: null,
          maintenanceEnd: null,
          texts: { en: "Podcasts are here" },
          href: null,
          updatedAt: "2026-12-24T10:00:00Z",
        },
      }),
    ),
  );
  renderWithQuery(Layout, {
    navStyle: "marquee",
    children: createRawSnippet(() => ({ render: () => "<p>page</p>" })),
  });

  const banner = await screen.findByText(/Podcasts are here/);
  const main = screen.getByRole("main");
  expect(main.contains(banner)).toBe(true);
  expect(
    banner.compareDocumentPosition(screen.getByText("page")) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
