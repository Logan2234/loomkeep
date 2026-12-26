import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import HistoryPage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));

function answer(run: object) {
  server.use(
    http.get(apiUrl("/import/history"), () =>
      HttpResponse.json({
        items: [
          {
            id: "run",
            sourceId: "trakt",
            status: "SUCCESS",
            domain: null,
            overwrite: false,
            itemCount: 187,
            finishedAt: "2026-06-04T10:00:00Z",
            ...run,
          },
        ],
        hasMore: false,
      }),
    ),
  );
}

describe("import history", () => {
  it("says the count once when an old run only kept a sentence", async () => {
    answer({ tiles: null, summary: "187 item(s) imported" });
    renderWithQuery(HistoryPage, {});

    await screen.findByText("Trakt");
    expect(
      screen.getByText(m.settings_import_history_items_many({ count: 187 }), {
        exact: false,
      }),
    ).toBeTruthy();
    expect(screen.queryByText("187 item(s) imported")).toBeNull();
  });

  it("keeps a sentence that says more than the count", async () => {
    answer({ tiles: null, summary: "12 series, 175 movies" });
    renderWithQuery(HistoryPage, {});

    expect(await screen.findByText("12 series, 175 movies")).toBeTruthy();
  });
});
