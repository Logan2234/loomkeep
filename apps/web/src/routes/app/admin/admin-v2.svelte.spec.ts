import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminPageShell from "./AdminPageShell.svelte";
import Jobs from "./jobs/+page.svelte";
import Security from "./security/+page.svelte";

vi.mock(
  "$app/state",
  async () => await import("#lib/test/navigation.svelte.js"),
);
vi.mock("$app/navigation", () => ({
  afterNavigate: () => {},
  goto: vi.fn(),
}));
vi.mock("#lib/auth/auth.svelte.js", () => ({
  auth: { isAdmin: true, user: null, clear: vi.fn() },
}));

beforeEach(() => {
  applyUiVersion(true);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  applyUiVersion(false);
  vi.unstubAllGlobals();
});

const run = (status: "SUCCESS" | "FAILURE") => ({
  id: `run-${status}`,
  startedAt: "2026-10-04T13:00:00Z",
  finishedAt: "2026-10-04T13:00:01Z",
  status,
  summary: status === "SUCCESS" ? "Nothing new" : null,
  error: status === "FAILURE" ? "TMDB is down" : null,
});
const job = (key: string, runs: unknown[], overdueSince: string | null) => ({
  key,
  runs,
  timeZone: "Europe/Paris",
  nextRunAt: null,
  overdueSince,
  runningSince: null,
});

describe("the V2's tasks", () => {
  beforeEach(() =>
    server.use(
      http.get(apiUrl("/admin/jobs"), () =>
        HttpResponse.json({
          jobs: [
            job("notifications.scan", [run("FAILURE")], null),
            job("backup.run", [run("SUCCESS")], "2026-10-05T01:00:00Z"),
          ],
        }),
      ),
    ),
  );

  it("narrows to the ones that failed, and opens one on its history", async () => {
    visit("/app/admin/jobs");
    renderWithQuery(Jobs, {});
    await screen.findByText(m.admin_job_backup());

    await userEvent.click(
      screen.getByRole("button", {
        name: new RegExp(`^${m.admin_jobs_filter_failed()} 1$`),
      }),
    );
    expect(screen.queryByText(m.admin_job_backup())).toBe(null);

    expect(screen.queryByText("TMDB is down")).toBe(null);
    await userEvent.click(
      screen.getByRole("button", {
        name: new RegExp(`^${m.admin_job_notifications_scan()}`),
      }),
    );
    expect(await screen.findByText("TMDB is down")).toBeTruthy();
  });

  it("opens the one a link names", async () => {
    visit("/app/admin/jobs#job-backup.run");
    renderWithQuery(Jobs, {});

    expect(await screen.findByText("Nothing new")).toBeTruthy();
  });
});

it("folds repeated failures into a line that keeps every attempt", async () => {
  const attempt = (id: string, userAgent: string) => ({
    id,
    type: "LOGIN_FAILED",
    createdAt: "2026-10-04T13:00:00Z",
    identifier: "logan",
    detail: null,
    userAgent,
    userId: "u1",
  });
  server.use(
    http.get(apiUrl("/admin/security/summary"), () =>
      HttpResponse.json({
        loginFailed24h: 0,
        loginFailed7d: 2,
        loginFailed30d: 2,
        loginFailedTotal: 2,
        topTargets7d: [],
      }),
    ),
    http.get(apiUrl("/admin/security"), () =>
      HttpResponse.json({
        items: [attempt("a", "Firefox"), attempt("b", "Chrome")],
        page: 1,
        hasMore: false,
      }),
    ),
  );
  visit("/app/admin/security");
  renderWithQuery(Security, {});

  const line = await screen.findByRole("button", {
    name: new RegExp(m.admin_security_times({ count: 2 })),
  });
  await userEvent.click(line);
  const details = document.getElementById("security-a")!;
  expect(within(details).getByText("Firefox")).toBeTruthy();
  expect(within(details).getByText("Chrome")).toBeTruthy();
});

it("brings the search with its shortcut, on a page without a field", async () => {
  renderWithQuery(AdminPageShell, {
    pathname: "/app/admin/users",
    children: createRawSnippet(() => ({ render: () => "<p>Users</p>" })),
  });
  expect(screen.queryByRole("searchbox")).toBe(null);

  await userEvent.keyboard("{Control>}k{/Control}");
  const field = await screen.findByRole("searchbox");
  await waitFor(() => expect(document.activeElement).toBe(field));

  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("searchbox")).toBe(null));
});
