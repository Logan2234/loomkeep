import type { LibraryEntryDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it } from "vitest";
import TonightPickWidget from "./TonightPickWidget.svelte";

beforeEach(() => {
  auth.user = { id: "u1" } as UserDto;
});

afterEach(() => {
  auth.user = null;
  applyUiVersion(false);
});

const planned = (id: string, title: string, upcoming?: boolean) =>
  ({
    id,
    status: "PLANNED",
    mediaItem: {
      id: `m-${id}`,
      type: "MOVIE",
      title,
      coverUrl: null,
      canonicalSource: "TMDB",
      sourceId: id,
      ...(upcoming ? { upcoming } : {}),
    },
  }) as LibraryEntryDto;

it("never picks a film that isn't out yet", async () => {
  server.use(
    http.get(apiUrl("/media"), () =>
      HttpResponse.json({
        items: [planned("1", "Avengers: Doomsday", true)],
        hasMore: false,
      }),
    ),
  );

  renderWithQuery(TonightPickWidget, {
    widget: { id: "w1", type: "tonightPick", x: 0, y: 0, w: 2, h: 2 },
    size: { width: 400, height: 240 },
  });

  expect(await screen.findByText(m.home_tonight_pick_empty())).toBeTruthy();
  expect(screen.queryAllByText("Avengers: Doomsday")).toHaveLength(0);
});

it("offers other ideas in the V2, each work once before coming back", async () => {
  applyUiVersion(true);
  const titles = ["Alien", "Brazil", "Casino"];
  server.use(
    http.get(apiUrl("/media"), () =>
      HttpResponse.json({
        items: titles.map((title, i) => planned(String(i), title)),
        hasMore: false,
      }),
    ),
  );
  renderWithQuery(TonightPickWidget, {
    widget: { id: "w1", type: "tonightPick", x: 0, y: 0, w: 4, h: 5 },
    size: { width: 400, height: 264 },
  });
  const another = await screen.findByRole("button", {
    name: m.home_tonight_pick_another(),
  });
  const shown = () => screen.getByRole("link").textContent.trim();

  const seen = [shown()];

  for (const _ of titles) {
    await fireEvent.click(another);
    seen.push(shown());
  }

  expect([...seen.slice(0, 3)].sort()).toEqual(titles);
  expect(seen[3]).toBe(seen[0]);
});
