import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CalendarSubscribeModal from "./CalendarSubscribeModal.svelte";

describe("CalendarSubscribeModal", () => {
  it("copies the premieres calendar link, fed by the same token", async () => {
    server.use(
      http.get(apiUrl("/users/me/calendar-token"), () =>
        HttpResponse.json({ token: "tok" }),
      ),
    );
    // After setup: user-event installs its own clipboard stub.
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    renderWithQuery(CalendarSubscribeModal, { onclose: () => {} });

    await screen.findByText(m.calendar_premieres_feed_title());
    const [, premieresButton] = screen.getAllByRole("button", {
      name: m.common_copy_link(),
    });
    await user.click(premieresButton);

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        apiUrl("/library/premieres.ics?token=tok"),
      ),
    );
  });
});

describe("CalendarSubscribeModal, V2", () => {
  beforeEach(() => {
    applyUiVersion(true);
    server.use(
      http.get(apiUrl("/users/me/calendar-token"), () =>
        HttpResponse.json({ token: "tok" }),
      ),
    );
  });
  afterEach(() => applyUiVersion(false));

  const webcal = (path: string) =>
    apiUrl(`/library/${path}?token=tok`).replace(/^https?:/, "webcal:");

  it("opens Google Calendar on the calendar chosen, or the device's own", async () => {
    const user = userEvent.setup();
    renderWithQuery(CalendarSubscribeModal, { onclose: () => {} });

    const google = () =>
      new URL(
        screen
          .getByRole("link", { name: m.calendar_open_google() })
          .getAttribute("href")!,
      ).searchParams.get("cid");
    await screen.findByRole("link", { name: m.calendar_open_google() });
    expect(google()).toBe(webcal("calendar.ics"));

    await user.click(
      screen.getByRole("radio", {
        name: new RegExp(m.calendar_premieres_feed_title()),
      }),
    );
    expect(google()).toBe(webcal("premieres.ics"));

    // The choice holds from one app to the next.
    await user.click(screen.getByRole("button", { name: "Apple" }));
    expect(
      screen
        .getByRole("link", { name: m.calendar_open_apple() })
        .getAttribute("href"),
    ).toBe(webcal("premieres.ics"));
  });

  it("shows the address when the browser refuses to copy it", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error());
    renderWithQuery(CalendarSubscribeModal, { onclose: () => {} });

    await user.click(
      await screen.findByRole("button", { name: m.calendar_app_feed() }),
    );
    const address = apiUrl("/library/releases.atom?token=tok");
    expect(screen.queryByText(address)).toBeNull();
    await user.click(screen.getByRole("button", { name: m.feed_copy_atom() }));
    expect(await screen.findByText(address)).toBeTruthy();
  });
});
