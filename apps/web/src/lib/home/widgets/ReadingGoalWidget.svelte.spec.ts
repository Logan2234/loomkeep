import { invalidate } from "#lib/api/invalidations.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, it } from "vitest";
import ReadingGoalWidget from "./ReadingGoalWidget.svelte";

const year = new Date().getFullYear();
const size = { width: 320, height: 200 };
let goal = { year, target: 12, completed: 3 };

function serveGoal() {
  goal = { year, target: 12, completed: 3 };
  server.use(
    http.get(apiUrl("/books/reading-goal"), () => HttpResponse.json(goal)),
    http.put(apiUrl("/books/reading-goal"), async ({ request }) => {
      goal = { ...goal, ...((await request.json()) as object) };
      return HttpResponse.json(goal);
    }),
  );
}

it("follows a book finished elsewhere", async () => {
  serveGoal();
  const { client } = renderWithQuery(ReadingGoalWidget, { size });
  await screen.findByText(
    m.reading_goal_count_many({ completed: 3, target: 12 }),
  );

  goal.completed = 4;
  for (const queryKey of invalidate.library())
    void client.invalidateQueries({ queryKey });

  await screen.findByText(
    m.reading_goal_count_many({ completed: 4, target: 12 }),
  );
});

it("shows the goal just saved", async () => {
  serveGoal();
  const user = userEvent.setup();
  renderWithQuery(ReadingGoalWidget, { size });

  await user.click(
    await screen.findByRole("button", { name: m.common_edit() }),
  );
  const field = screen.getByRole("spinbutton");
  await user.clear(field);
  await user.type(field, "20");
  await user.click(screen.getByRole("button", { name: m.common_save() }));

  await screen.findByText(
    m.reading_goal_count_many({ completed: 3, target: 20 }),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("says when the goal can't be loaded", async () => {
  server.use(
    http.get(apiUrl("/books/reading-goal"), () =>
      HttpResponse.json({}, { status: 500 }),
    ),
  );
  const { container } = renderWithQuery(ReadingGoalWidget, { size });

  await waitFor(() => expect(container.querySelector(".skeleton")).toBeNull());
});
