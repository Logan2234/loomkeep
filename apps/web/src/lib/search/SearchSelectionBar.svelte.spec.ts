import { m } from "#lib/paraglide/messages.js";
import { SearchSelection } from "#lib/search/search-selection.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SearchSelectionBar from "./SearchSelectionBar.svelte";

const DUNE = "/app/media/movie/438631";
const HADES = "/app/games/113112";

const tracked = vi.fn();
const listed = vi.fn();

beforeEach(() => {
  tracked.mockClear();
  listed.mockClear();
  server.use(
    http.get(apiUrl("/lists/editable"), () =>
      HttpResponse.json([{ id: "sf", title: "Top SF" }]),
    ),
    http.put(apiUrl("/media"), () => {
      tracked();
      return HttpResponse.json({ mediaItem: { id: "movie-1" } });
    }),
    http.put(apiUrl("/games"), () => {
      tracked();
      return HttpResponse.json({ game: { id: "game-1" } });
    }),
    http.post(apiUrl("/lists/:id/items"), () =>
      HttpResponse.json({ id: "item" }, { status: 201 }),
    ),
    http.post(apiUrl("/lists/:id/works"), async ({ params, request }) => {
      const { work } = (await request.json()) as { work: string };
      listed(params.id, work);
      return work === HADES
        ? HttpResponse.json(
            { statusCode: 409, code: ErrorCode.ListItemAlreadyExists },
            { status: 409 },
          )
        : HttpResponse.json({ id: "item" }, { status: 201 });
    }),
  );
});

describe("SearchSelectionBar", () => {
  it("adds the works to a list without tracking them, one already in it included", async () => {
    const success = vi.spyOn(toast, "success");
    const selection = new SearchSelection();
    selection.toggle(DUNE);
    selection.toggle(HADES);
    renderWithQuery(SearchSelectionBar, { selection });
    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", { name: m.search_selection_list() }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Top SF" }));

    await waitFor(() =>
      expect(success).toHaveBeenCalledWith(
        m.search_selection_listed_many({ count: 2, list: "Top SF" }),
      ),
    );
    expect(listed).toHaveBeenCalledWith("sf", DUNE);
    expect(listed).toHaveBeenCalledWith("sf", HADES);
    expect(tracked).not.toHaveBeenCalled();
    expect(selection.active).toBe(false);
  });
});
