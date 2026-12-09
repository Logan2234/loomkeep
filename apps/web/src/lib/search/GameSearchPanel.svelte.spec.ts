import type { GameSearchResultDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import GameSearchPanel from "./GameSearchPanel.svelte";

const result = (
  sourceId: string,
  title: string,
  extra: Partial<GameSearchResultDto> = {},
): GameSearchResultDto => ({
  source: "IGDB",
  sourceId,
  title,
  year: 2023,
  coverUrl: null,
  isAdult: false,
  kind: null,
  via: [],
  ...extra,
});

describe("GameSearchPanel", () => {
  it("says why a game shows for a search on its add-on, edition or compilation", async () => {
    server.use(
      http.get(apiUrl("/games/search"), () =>
        HttpResponse.json({
          results: [
            result("1877", "Cyberpunk 2077", {
              via: [{ kind: "ADDON", title: "Phantom Liberty" }],
            }),
            result("132181", "Resident Evil 4", { kind: "REMAKE" }),
            result("11133", "Dark Souls III", {
              via: [
                {
                  kind: "COMPILATION",
                  title: "The Witcher 3: Wild Hunt + Dark Souls III",
                },
              ],
            }),
          ],
        }),
      ),
      http.get(apiUrl("/games"), () =>
        HttpResponse.json({ items: [], hasMore: false }),
      ),
    );
    renderWithQuery(GameSearchPanel, { query: "liberty" });

    expect(
      await screen.findByText(
        m.game_search_via_addon({ title: "Phantom Liberty" }),
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        m.game_search_via_compilation({
          title: "The Witcher 3: Wild Hunt + Dark Souls III",
        }),
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(new RegExp(m.game_version_kind_remake())),
    ).toBeTruthy();
  });
});
