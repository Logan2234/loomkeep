import { LibraryFilters } from "#lib/library/library-filters.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { formatRuntime } from "#lib/ui/format.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import BacklogFigure from "./BacklogFigure.svelte";

function setup(backlog: object) {
  const queries: string[] = [];
  server.use(
    http.get(apiUrl("/podcasts/backlog"), ({ request }) => {
      queries.push(new URL(request.url).search);
      return HttpResponse.json(backlog);
    }),
  );
  const filters = new LibraryFilters(new URLSearchParams("fav=1"), {
    domain: "PODCASTS",
    defaultSort: "waiting",
    sorts: () => [],
    unpickedStatuses: () => ["TO_LISTEN", "LISTENING"],
  });
  renderWithQuery(BacklogFigure, { filters });
  return { filters, queries };
}

describe("BacklogFigure", () => {
  it("adds up what waits, then keeps the late shows and gives the others back", async () => {
    const { filters, queries } = setup({
      shows: 5,
      episodes: 23,
      minutes: 708,
      estimated: true,
    });
    const figure = `${m.podcast_backlog_many({ count: "23" })}, ~${formatRuntime(708)}`;

    await userEvent.click(await screen.findByRole("button", { name: figure }));
    expect(filters.backlog).toBe("LATE");
    await userEvent.click(
      screen.getByRole("button", { name: m.podcast_backlog_show_all() }),
    );
    expect(filters.backlog).toBeNull();
    // The figure follows the other filters, not its own.
    expect(queries).toHaveLength(1);
    expect(queries[0]).toContain("favorite=true");
  });

  it("says nothing when nothing waits", async () => {
    const { queries } = setup({
      shows: 0,
      episodes: 0,
      minutes: null,
      estimated: false,
    });
    await waitFor(() => expect(queries).toHaveLength(1));
    expect(screen.queryByRole("button")).toBeNull();
  });
});
