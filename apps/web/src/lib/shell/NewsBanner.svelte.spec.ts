import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import NewsBanner from "./NewsBanner.svelte";

vi.mock(
  "$app/state",
  async () => await import("#lib/test/navigation.svelte.js"),
);

const announcement = {
  template: "custom",
  severity: "warning",
  placement: "all",
  dismissible: true,
  startsAt: null,
  endsAt: null,
  maintenanceStart: null,
  maintenanceEnd: null,
  texts: { en: "Back in an hour", fr: "De retour dans une heure" },
  href: null,
  updatedAt: "2026-12-06T10:00:00Z",
};

function serve(body: unknown) {
  server.use(
    http.get(apiUrl("/announcement"), () =>
      HttpResponse.json({ announcement: body }),
    ),
  );
}

describe("NewsBanner", () => {
  beforeEach(() => {
    localStorage.clear();
    visit("/app");
  });

  it("shows what an admin published", async () => {
    serve(announcement);
    renderWithQuery(NewsBanner, {});

    expect(await screen.findByText(/Back in an hour/)).toBeTruthy();
  });

  it("shows nothing when there is no announcement", async () => {
    serve(null);
    renderWithQuery(NewsBanner, {});

    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });

  it("stays out of the pages it is not meant for", async () => {
    serve({ ...announcement, placement: "public" });
    renderWithQuery(NewsBanner, {});

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/Back in an hour/)).toBeNull();
  });

  it("stays closed once closed, until it is published again", async () => {
    const user = userEvent.setup();
    serve(announcement);
    const first = renderWithQuery(NewsBanner, {});

    await screen.findByText(/Back in an hour/);
    await user.click(screen.getByRole("button", { name: m.common_close() }));
    expect(screen.queryByText(/Back in an hour/)).toBeNull();
    first.unmount();

    renderWithQuery(NewsBanner, {});
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/Back in an hour/)).toBeNull();

    serve({ ...announcement, updatedAt: "2026-12-06T11:00:00Z" });
    renderWithQuery(NewsBanner, {});
    expect(await screen.findByText(/Back in an hour/)).toBeTruthy();
  });
});
