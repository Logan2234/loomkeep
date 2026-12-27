import { ROADMAP_URL } from "#lib/constants/external-links.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import InstanceSurveyDialog from "./InstanceSurveyDialog.svelte";
import { surveyDialog } from "./survey-dialog.svelte.js";

let sent: unknown;
let shown: number;
let dismissed: number;

function serve(state: "modal" | "row" | "link" | "none") {
  server.use(
    http.get(apiUrl("/admin/survey"), () => HttpResponse.json({ state })),
    http.post(apiUrl("/admin/survey/shown"), () => {
      shown += 1;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(apiUrl("/admin/survey/dismiss"), () => {
      dismissed += 1;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(apiUrl("/admin/survey"), async ({ request }) => {
      sent = await request.json();
      return new HttpResponse(null, { status: 204 });
    }),
  );
}

beforeEach(() => {
  surveyDialog.open = false;
  sent = null;
  shown = 0;
  dismissed = 0;
});

afterEach(() => applyUiVersion(false));

describe("InstanceSurveyDialog", () => {
  it("comes up by itself once the wait is over, and records that it did", async () => {
    serve("modal");
    renderWithQuery(InstanceSurveyDialog, {});

    expect(await screen.findByRole("dialog")).toBeTruthy();
    await waitFor(() => expect(shown).toBe(1));
  });

  it("stays closed while the survey is only a row or a link", async () => {
    serve("row");
    renderWithQuery(InstanceSurveyDialog, {});

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(shown).toBe(0);
  });

  it("opens from the dashboard on demand", async () => {
    serve("link");
    renderWithQuery(InstanceSurveyDialog, {});
    surveyDialog.open = true;

    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(shown).toBe(0);
  });

  it("cannot send an empty survey, then sends what was picked and thanks", async () => {
    serve("modal");
    const user = userEvent.setup();
    renderWithQuery(InstanceSurveyDialog, {});
    await screen.findByRole("dialog");

    const send = screen.getByRole("button", { name: m.common_send() });
    expect((send as HTMLButtonElement).disabled).toBe(true);

    await user.type(
      screen.getByLabelText(m.admin_survey_q_email()),
      "me@example.com",
    );
    expect((send as HTMLButtonElement).disabled).toBe(true);

    await user.click(
      screen.getByRole("button", { name: m.admin_survey_audience_family() }),
    );
    await user.click(screen.getByRole("button", { name: m.common_Books() }));
    await user.click(screen.getByRole("button", { name: m.common_Music() }));
    await user.click(screen.getByRole("button", { name: m.common_Music() }));
    await user.click(send);

    await waitFor(() =>
      expect(sent).toEqual({
        audience: "FAMILY",
        media: ["BOOKS"],
        email: "me@example.com",
      }),
    );
    const roadmap = await screen.findByRole("link", {
      name: m.admin_survey_roadmap(),
    });
    expect(roadmap.getAttribute("href")).toBe(ROADMAP_URL);
  });

  it("holds the send back while the e-mail address is malformed", async () => {
    serve("modal");
    const user = userEvent.setup();
    renderWithQuery(InstanceSurveyDialog, {});
    await screen.findByRole("dialog");

    await user.click(
      screen.getByRole("button", { name: m.admin_survey_hosting_nas() }),
    );
    const send = screen.getByRole("button", {
      name: m.common_send(),
    }) as HTMLButtonElement;
    expect(send.disabled).toBe(false);

    await user.type(screen.getByLabelText(m.admin_survey_q_email()), "me@");
    expect(send.disabled).toBe(true);

    await user.type(
      screen.getByLabelText(m.admin_survey_q_email()),
      "example.com",
    );
    expect(send.disabled).toBe(false);
  });

  it("never offers the survey again from the quiet button", async () => {
    serve("modal");
    const user = userEvent.setup();
    renderWithQuery(InstanceSurveyDialog, {});
    await screen.findByRole("dialog");

    await user.click(
      screen.getByRole("button", { name: m.admin_survey_never() }),
    );

    await waitFor(() => expect(dismissed).toBe(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("lists what will be sent, including the automatic fields", async () => {
    serve("modal");
    const user = userEvent.setup();
    renderWithQuery(InstanceSurveyDialog, {});
    await screen.findByRole("dialog");

    await user.click(
      screen.getByRole("button", { name: m.admin_survey_hosting_nas() }),
    );
    await user.click(
      screen.getByRole("button", { name: m.admin_survey_sent_toggle() }),
    );

    expect(screen.getByText(m.admin_survey_line_version())).toBeTruthy();
    expect(screen.getByText(m.common_language())).toBeTruthy();
    expect(screen.getByText(m.admin_survey_line_hosting())).toBeTruthy();
  });

  it("asks in three steps in the V2 and keeps the answers of each", async () => {
    applyUiVersion(true);
    serve("modal");
    const user = userEvent.setup();
    renderWithQuery(InstanceSurveyDialog, {});
    await screen.findByRole("dialog");

    await user.click(
      screen.getByRole("button", { name: m.admin_survey_audience_family() }),
    );
    expect(screen.queryByRole("button", { name: m.common_send() })).toBeNull();

    await user.click(screen.getByRole("button", { name: m.common_next() }));
    await user.click(
      await screen.findByRole("button", { name: m.admin_survey_reason_free() }),
    );
    await user.click(screen.getByRole("button", { name: m.common_next() }));
    await user.click(
      await screen.findByRole("button", { name: m.common_send() }),
    );

    await waitFor(() =>
      expect(sent).toEqual({ audience: "FAMILY", reasons: ["FREE"] }),
    );
  });
});
