import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminPageShell from "./AdminPageShell.svelte";
import EmailTab from "./communications/components/EmailTab.svelte";
import Jobs from "./jobs/+page.svelte";
import Reports from "./reports/+page.svelte";
import Security from "./security/+page.svelte";
import Services from "./services/+page.svelte";

vi.mock(
  "$app/state",
  async () => await import("#lib/test/navigation.svelte.js"),
);
vi.mock("$app/navigation", () => ({
  afterNavigate: () => {},
  goto: vi.fn(),
}));
vi.mock("#lib/auth/auth.svelte.js", () => ({
  auth: {
    isAdmin: true,
    user: { email: "admin@example.com" },
    clear: vi.fn(),
  },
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

it("says a new test of the services is running until they have answered", async () => {
  let asked = 0;
  server.use(
    http.get(apiUrl("/admin/services"), async () => {
      if (++asked > 1) await delay(50);
      return HttpResponse.json({
        checkedAt: "2026-10-04T13:00:00Z",
        services: [],
      });
    }),
    http.get(apiUrl("/admin/update"), () =>
      HttpResponse.json({ enabled: false }),
    ),
  );
  visit("/app/admin/services");
  renderWithQuery(Services, {});
  await waitFor(() => expect(asked).toBe(1));

  const again = await screen.findByRole("button", {
    name: m.admin_services_test_again(),
  });
  await waitFor(() => expect(again).toHaveProperty("disabled", false));
  await userEvent.click(again);

  expect(again).toHaveProperty("disabled", true);
  await waitFor(() => expect(again).toHaveProperty("disabled", false));
  expect(asked).toBe(2);
});

describe("the V2's services", () => {
  const service = (key: string, over: object) => ({
    key,
    label: key,
    required: false,
    configured: true,
    reachable: true,
    ...over,
  });

  const show = (hash = "") => {
    server.use(
      http.get(apiUrl("/admin/services"), () =>
        HttpResponse.json({
          checkedAt: "2026-10-04T13:00:00Z",
          services: [
            service("tmdb", { latencyMs: 84 }),
            service("igdb", { reachable: false, detail: "Bad client id" }),
            service("smtp", { configured: false, required: true }),
            service("spotify", { configured: false }),
            service("bgg", {
              configured: false,
              keyUrl: "https://example.test/key",
            }),
          ],
        }),
      ),
      http.get(apiUrl("/admin/update"), () =>
        HttpResponse.json({ enabled: false }),
      ),
    );
    visit(`/app/admin/services${hash}`);
    renderWithQuery(Services, {});
  };

  const section = async (title: string) =>
    (await screen.findByRole("heading", { name: title })).closest("section")!;

  it("puts what is down or missing before what runs, and folds the rest", async () => {
    show();
    const todo = await section(m.admin_services_todo());
    expect(within(todo).getAllByRole("listitem")).toHaveLength(2);
    expect(within(todo).getByText(m.admin_services_silent())).toBeTruthy();

    const running = await section(m.admin_services_running());
    expect(
      within(running).getByText(m.admin_services_answers({ ms: "84" })),
    ).toBeTruthy();

    expect(screen.queryByText(/spotify/i)).toBe(null);
    await userEvent.click(
      screen.getByRole("button", {
        name: new RegExp(m.admin_services_unset()),
      }),
    );
    expect(screen.getByText(/spotify/i)).toBeTruthy();
  });

  it("opens a row only when it holds more, and offers a missing key on it", async () => {
    show("#service-bgg");
    const running = await section(m.admin_services_running());
    expect(within(running).queryByRole("button")).toBe(null);

    const link = screen.getByRole("link", { name: m.admin_services_get_key() });
    expect(link.getAttribute("href")).toBe("https://example.test/key");
    expect(screen.queryByRole("button", { name: /bgg/i })).toBe(null);
  });

  it("says why one is down once opened", async () => {
    show();
    const todo = await section(m.admin_services_todo());
    expect(screen.queryByText("Bad client id")).toBe(null);
    await userEvent.click(within(todo).getByRole("button", { name: /igdb/i }));
    expect(await screen.findByText("Bad client id")).toBeTruthy();
  });
});

it("keeps the reports to handle above the decided ones, and closes one", async () => {
  const report = (id: string, status: string, label: string) => ({
    id,
    targetType: "COMMENT",
    targetId: id,
    category: null,
    motif: null,
    profilePart: null,
    reason: "Rude",
    status,
    createdAt: "2026-10-04T13:00:00Z",
    resolvedAt: status === "PENDING" ? null : "2026-10-05T13:00:00Z",
    reporter: null,
    targetOwner: { username: "alice", reportCount: 1 },
    target: {
      label,
      deleted: false,
      editedAfterReport: false,
      authorDeleted: false,
      targetOwnerUsername: "alice",
    },
  });
  server.use(
    http.get(apiUrl("/admin/reports/summary"), () =>
      HttpResponse.json({
        pending: 1,
        resolved: 1,
        dismissed: 0,
        medianResolutionHours: 24,
        foundedPercent: 100,
        topReporters: [],
      }),
    ),
    http.get(apiUrl("/admin/reports"), ({ request }) => {
      const status = new URL(request.url).searchParams.get("status")!;
      return HttpResponse.json({
        items: [
          status === "PENDING"
            ? report("a", status, "To read")
            : report("b", status, "Already read"),
        ],
        hasMore: false,
      });
    }),
  );
  visit("/app/admin/reports");
  renderWithQuery(Reports, {});

  expect(await screen.findByText("To read")).toBeTruthy();
  const decided = await screen.findByRole("button", {
    name: new RegExp(`^${m.report_status_resolved()}.*@alice`),
  });
  expect(screen.queryByText("Already read")).toBe(null);
  await userEvent.click(decided);
  expect(await screen.findByText("Already read")).toBeTruthy();

  await userEvent.click(
    screen.getByRole("button", { name: m.admin_reports_close() }),
  );
  await waitFor(() => expect(screen.queryByText("To read")).toBe(null));
  expect(screen.getByText(m.admin_reports_queue_empty())).toBeTruthy();
});

it("sends an e-mail's test to one's own address by default", async () => {
  let sentTo: unknown;
  server.use(
    http.get(apiUrl("/admin/emails"), () =>
      HttpResponse.json({
        smtpConfigured: true,
        templates: [{ key: "welcome", fields: [] }],
      }),
    ),
    http.get(apiUrl("/admin/emails/:key/preview"), () =>
      HttpResponse.json({ subject: "Hi", html: "<p>Hi</p>", text: "Hi" }),
    ),
    http.post(apiUrl("/admin/emails/:key/test"), async ({ request }) => {
      sentTo = ((await request.json()) as { to: string }).to;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  visit("/app/admin/communications");
  renderWithQuery(EmailTab, {});

  await userEvent.click(
    await screen.findByRole("button", {
      name: m.admin_communications_send_sample(),
    }),
  );
  await userEvent.click(screen.getByRole("button", { name: m.common_send() }));
  await waitFor(() => expect(sentTo).toBe("admin@example.com"));
});
