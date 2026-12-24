import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import AnnouncementTab from "./AnnouncementTab.svelte";

let sent: unknown;
let removed: boolean;

function serve(announcement: unknown = null) {
  sent = null;
  removed = false;
  server.use(
    http.get(apiUrl("/announcement"), () =>
      HttpResponse.json({ announcement }),
    ),
    http.put(apiUrl("/admin/announcement"), async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json({ announcement: null });
    }),
    http.delete(apiUrl("/admin/announcement"), () => {
      removed = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
}

describe("AnnouncementTab", () => {
  beforeEach(() => serve());

  it("publishes a custom text once it says something", async () => {
    const user = userEvent.setup();
    renderWithQuery(AnnouncementTab, {});

    await user.click(
      await screen.findByRole("combobox", {
        name: new RegExp(m.admin_announcement_template()),
      }),
    );
    await user.click(
      screen.getByRole("option", {
        name: new RegExp(m.admin_announcement_template_custom()),
      }),
    );

    const publish = screen.getByRole("button", { name: m.common_publish() });
    expect((publish as HTMLButtonElement).disabled).toBe(true);

    await user.type(document.getElementById("announcement-text-en")!, "Hello");
    expect((publish as HTMLButtonElement).disabled).toBe(false);
    await user.click(publish);

    await waitFor(() =>
      expect(sent).toMatchObject({
        template: "custom",
        severity: "warning",
        placement: "all",
        dismissible: true,
        startsAt: null,
        endsAt: null,
        texts: expect.objectContaining({ en: "Hello" }),
        href: null,
      }),
    );
  });

  it("publishes the work in progress preset as it is, with its preview", async () => {
    const user = userEvent.setup();
    renderWithQuery(AnnouncementTab, {});

    await user.click(
      await screen.findByRole("combobox", {
        name: new RegExp(m.admin_announcement_template()),
      }),
    );
    await user.click(
      screen.getByRole("option", {
        name: new RegExp(m.admin_announcement_template_work_in_progress()),
      }),
    );

    expect(
      screen.getByText(m.news_banner_work_in_progress(), { exact: false }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: m.common_publish() }));

    await waitFor(() =>
      expect(sent).toMatchObject({ template: "work_in_progress" }),
    );
  });

  it("starts from what is published, and removes it", async () => {
    serve({
      template: "degraded_service",
      severity: "info",
      placement: "app",
      dismissible: false,
      startsAt: null,
      endsAt: null,
      maintenanceStart: null,
      maintenanceEnd: null,
      texts: {},
      href: "/app/settings",
      updatedAt: "2026-12-06T10:00:00Z",
    });
    const user = userEvent.setup();
    renderWithQuery(AnnouncementTab, {});

    const link = (await screen.findByLabelText(
      new RegExp(m.admin_announcement_href()),
    )) as HTMLInputElement;
    expect(link.value).toBe("/app/settings");

    await user.click(screen.getByRole("button", { name: m.common_remove() }));
    await waitFor(() => expect(removed).toBe(true));
  });
});
