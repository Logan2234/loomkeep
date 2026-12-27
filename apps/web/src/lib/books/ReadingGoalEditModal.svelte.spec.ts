import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, expect, it, vi } from "vitest";
import ReadingGoalEditModal from "./ReadingGoalEditModal.svelte";

afterEach(() => applyUiVersion(false));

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
    onclose: vi.fn(),
  });

  await user.type(screen.getByRole("spinbutton"), "12");
  await user.click(screen.getByRole("button", { name: m.common_save() }));

  expect(await screen.findByText(m.apierr_validation_failed())).toBeTruthy();
});

it("steps the goal, says its pace and removes it", async () => {
  applyUiVersion(true);
  const user = userEvent.setup();
  const onclose = vi.fn();
  let removed = false;
  server.use(
    http.delete(apiUrl("/books/reading-goal/2026"), () => {
      removed = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithQuery(ReadingGoalEditModal, {
    year: 2026,
    goal: { year: 2026, target: 11, completed: 3 },
    onclose,
  });

  await user.click(screen.getByRole("button", { name: m.reading_goal_more() }));
  expect(screen.getByRole<HTMLInputElement>("spinbutton").value).toBe("12");
  expect(
    screen.getByText(m.reading_goal_pace_monthly(), { exact: false })
      .textContent,
  ).toContain(m.reading_goal_already({ count: 3 }));

  await user.click(
    screen.getByRole("button", { name: m.reading_goal_remove() }),
  );
  await waitFor(() => expect(onclose).toHaveBeenCalledOnce());
  expect(removed).toBe(true);
});
