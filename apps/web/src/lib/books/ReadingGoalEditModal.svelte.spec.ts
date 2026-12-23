import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import ReadingGoalEditModal from "./ReadingGoalEditModal.svelte";

it("says so when the API refuses the field", async () => {
  const user = userEvent.setup();
  server.use(
    http.all(apiUrl("/books/*"), () =>
      HttpResponse.json(
        {
          code: ErrorCode.ValidationFailed,
          details: [{ field: "target", constraint: "max" }],
        },
        { status: 400 },
      ),
    ),
  );
  renderWithQuery(ReadingGoalEditModal, {
    year: 2026,
    goal: null,
    onSaved: vi.fn(),
    onclose: vi.fn(),
  });

  await user.type(screen.getByRole("spinbutton"), "12");
  await user.click(screen.getByRole("button", { name: m.common_save() }));

  expect(await screen.findByText(m.apierr_validation_failed())).toBeTruthy();
});
