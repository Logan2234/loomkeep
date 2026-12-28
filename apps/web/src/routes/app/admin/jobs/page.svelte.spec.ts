import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import Jobs from "./+page.svelte";

vi.mock("#lib/auth/auth.svelte.js", () => ({
  auth: { isAdmin: true, user: null, clear: vi.fn() },
}));

it("shows a line per job with the server's timing, and only blocks the running job", async () => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const launched = vi.fn();
  const jobs = [
    {
      key: "notifications.scan",
      runs: Array.from({ length: 50 }, (_, index) => ({
        id: `run-${index}`,
        jobKey: "notifications.scan",
        startedAt: "2026-10-04T13:00:00Z",
        finishedAt: "2026-10-04T13:00:00.306Z",
        status: index < 10 ? "FAILURE" : "SUCCESS",
        summary: index < 10 ? null : "Nothing new",
        error: index < 10 ? "Failed" : null,
      })),
      timeZone: "Europe/Paris",
      nextRunAt: "2026-10-04T14:00:00Z",
      overdueSince: null,
      runningSince: null,
    },
    {
      key: "backup.run",
      runs: [],
      timeZone: "Europe/Paris",
      nextRunAt: "2026-10-05T01:00:00Z",
      overdueSince: "2026-10-04T12:00:00Z",
      runningSince: "2026-10-04T13:02:00Z",
    },
  ];
  server.use(
    http.get(apiUrl("/admin/jobs"), () => HttpResponse.json({ jobs })),
    http.post(apiUrl("/admin/jobs/notifications.scan/run"), () => {
      launched();
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithQuery(Jobs, {});
  const row = async (name: string) =>
    (
      await screen.findByRole("button", { name: new RegExp(`^${name}`) })
    ).closest("li")!;
  const launchOf = (name: string) =>
    screen.getByRole<HTMLButtonElement>("button", {
      name: `${m.admin_jobs_launch()} : ${name}`,
    });

  const scan = await row(m.admin_job_notifications_scan());
  expect(launchOf(m.admin_job_backup()).disabled).toBe(true);
  expect(
    screen.getByText(m.admin_jobs_time_zone({ zone: "Europe/Paris" })),
  ).toBeTruthy();

  const user = userEvent.setup();
  await user.click(launchOf(m.admin_job_notifications_scan()));
  await vi.waitFor(() => expect(launched).toHaveBeenCalledOnce());

  await user.click(within(scan).getAllByRole("button")[0]);
  expect(await within(scan).findByText("20%")).toBeTruthy();
  expect(
    within(scan).getAllByRole("img", { name: m.common_failure() }),
  ).toHaveLength(10);
  vi.unstubAllGlobals();
});

it("lists the server's cron tasks apart, without a run button, and says when one isn't set up", async () => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const hostJob = (key: string, runs: object[]) => ({
    key,
    host: true,
    runs,
    timeZone: null,
    nextRunAt: null,
    overdueSince: null,
    runningSince: null,
  });
  server.use(
    http.get(apiUrl("/admin/jobs"), () =>
      HttpResponse.json({
        jobs: [
          hostJob("music.catalogImport", [
            {
              id: "import",
              jobKey: "music.catalogImport",
              startedAt: "2026-12-17T04:30:00Z",
              finishedAt: "2026-12-17T05:10:00Z",
              status: "SUCCESS",
              summary: "4712000 albums (20261216-002810)",
              error: null,
            },
          ]),
          hostJob("backup.offsite", []),
        ],
      }),
    ),
  );
  renderWithQuery(Jobs, {});

  const section = (
    await screen.findByRole("heading", { name: m.admin_jobs_host_title() })
  ).closest("section")!;
  const user = userEvent.setup();

  for (const [name, said] of [
    [m.admin_job_music_catalog_import(), "4712000 albums (20261216-002810)"],
    [m.admin_job_backup_offsite(), m.admin_jobs_host_not_configured()],
  ]) {
    await user.click(
      within(section).getByRole("button", { name: new RegExp(`^${name}`) }),
    );
    expect(
      await within(section).findByText(said, { exact: false }),
    ).toBeTruthy();
  }

  expect(
    within(section).queryByRole("button", {
      name: new RegExp(`^${m.admin_jobs_launch()}`),
    }),
  ).toBeNull();
});
