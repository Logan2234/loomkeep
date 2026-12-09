import type { GameAddonDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import GameAddonsSection from "./GameAddonsSection.svelte";

const addon = (
  sourceId: string,
  title: string,
  kind: GameAddonDto["kind"],
): GameAddonDto => ({
  sourceId,
  title,
  kind,
  year: 2016,
  coverUrl: null,
  upcoming: false,
});

const ADDONS = [
  addon("13166", "Blood and Wine", "EXPANSION"),
  addon("900", "Wolf Armor Pack", "PACK"),
];

describe("GameAddonsSection", () => {
  it("ticks an add-on owned, then offers to mark it finished", async () => {
    const saved: unknown[] = [];
    let rows: { sourceId: string; finished: boolean }[] = [];
    server.use(
      http.get(apiUrl("/games/entries/entry-1/addons"), () =>
        HttpResponse.json(rows),
      ),
      http.put(
        apiUrl("/games/entries/entry-1/addons/13166"),
        async ({ request }) => {
          const body = (await request.json()) as { finished: boolean };
          saved.push(body);
          rows = [{ sourceId: "13166", finished: body.finished }];
          return HttpResponse.json(rows[0]);
        },
      ),
    );
    renderWithQuery(GameAddonsSection, {
      addons: ADDONS,
      entryId: "entry-1",
    });

    const owned = await screen.findByRole("button", {
      name: m.game_addon_owned_label({ title: "Blood and Wine" }),
    });
    expect(
      screen.queryByRole("button", {
        name: m.game_addon_finished_label({ title: "Blood and Wine" }),
      }),
    ).toBeNull();

    await userEvent.click(owned);

    expect(owned.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(
      await screen.findByRole("button", {
        name: m.game_addon_finished_label({ title: "Blood and Wine" }),
      }),
    );
    await waitFor(() =>
      expect(saved).toEqual([
        { title: "Blood and Wine", finished: false },
        { title: "Blood and Wine", finished: true },
      ]),
    );
  });

  it("never offers to finish a pack", async () => {
    server.use(
      http.get(apiUrl("/games/entries/entry-1/addons"), () =>
        HttpResponse.json([{ sourceId: "900", finished: false }]),
      ),
    );
    renderWithQuery(GameAddonsSection, {
      addons: ADDONS,
      entryId: "entry-1",
    });

    const owned = await screen.findByRole("button", {
      name: m.game_addon_owned_label({ title: "Wolf Armor Pack" }),
    });
    await waitFor(() =>
      expect(owned.getAttribute("aria-pressed")).toBe("true"),
    );
    expect(
      screen.queryByRole("button", {
        name: m.game_addon_finished_label({ title: "Wolf Armor Pack" }),
      }),
    ).toBeNull();
  });

  it("lists the add-ons of a game outside the library, with nothing to tick", () => {
    renderWithQuery(GameAddonsSection, { addons: ADDONS, entryId: null });

    expect(screen.getByText("Blood and Wine")).toBeTruthy();
    expect(
      screen.queryByRole("button", {
        name: m.game_addon_owned_label({ title: "Blood and Wine" }),
      }),
    ).toBeNull();
  });
});
