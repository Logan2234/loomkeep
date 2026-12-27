import { ROADMAP_URL } from "#lib/constants/external-links.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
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

/** From the first step to the last, where the e-mail is asked and it is sent. */
async function toLastStep(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: m.common_next() }));
  await user.click(
    await screen.findByRole("button", { name: m.common_next() }),
  );
  return screen.findByRole<HTMLButtonElement>("button", {
    name: m.common_send(),
  });
}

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

    const send = await toLastStep(user);
    expect(send.disabled).toBe(true);
    await user.type(
      screen.getByLabelText(m.admin_survey_q_email()),
      "me@example.com",
    );
    expect(send.disabled).toBe(true);
    for (let step = 0; step < 2; step++)
      await user.click(
        await screen.findByRole("button", { name: m.common_back() }),
      );

    await user.click(
      await screen.findByRole("button", {
        name: m.admin_survey_audience_family(),
      }),
    );
    await user.click(screen.getByRole("button", { name: m.common_Books() }));
    await user.click(screen.getByRole("button", { name: m.common_Music() }));
    await user.click(screen.getByRole("button", { name: m.common_Music() }));
    await user.click(await toLastStep(user));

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
    const send = await toLastStep(user);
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
    await toLastStep(user);
    await user.click(
      screen.getByRole("button", { name: m.admin_survey_sent_toggle() }),
    );

    expect(screen.getByText(m.admin_survey_line_version())).toBeTruthy();
    expect(screen.getByText(m.common_language())).toBeTruthy();
    expect(screen.getByText(m.admin_survey_line_hosting())).toBeTruthy();
  });

  it("asks in three steps and keeps the answers of each", async () => {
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
