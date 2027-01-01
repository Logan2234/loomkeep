import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import Page from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const report = {
  id: "r1",
  targetType: "COMMENT",
  targetId: "c1",
  category: "SPAM",
  motif: null,
  profilePart: null,
  reason: "An advert",
  status: "PENDING",
  createdAt: "2026-12-26T10:00:00.000Z",
  resolvedAt: null,
  reporter: null,
  targetOwner: null,
  target: { label: "Buy now", href: null, targetOwnerUsername: "bob" },
};

it("applies a decision as soon as it is confirmed, with no toast", async () => {
  let decided = false;
  server.use(
    http.get(apiUrl("/admin/reports/summary"), () =>
      HttpResponse.json({
        pending: 1,
        resolved: 0,
        dismissed: 0,
        medianResolutionHours: null,
        foundedPercent: null,
        topReporters: [],
      }),
    ),
    http.get(apiUrl("/admin/reports"), ({ request }) =>
      HttpResponse.json({
        items:
          !decided &&
          new URL(request.url).searchParams.get("status") === "PENDING"
            ? [report]
            : [],
        total: 0,
        hasMore: false,
      }),
    ),
    http.get(apiUrl("/admin/users/options"), () =>
      HttpResponse.json({ items: [], hasMore: false }),
    ),
    http.post(apiUrl("/admin/reports/r1/take-down"), () => {
      decided = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const user = userEvent.setup();
  renderWithQuery(Page, {});

  await user.click(
    await screen.findByRole("button", {
      name: m.admin_reports_remove_content(),
    }),
  );
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: m.common_remove(),
    }),
  );

  await waitFor(() => expect(decided).toBe(true));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() =>
    expect(screen.getByText(m.admin_reports_queue_empty())).toBeTruthy(),
  );
  expect(toast.items).toEqual([]);
});
