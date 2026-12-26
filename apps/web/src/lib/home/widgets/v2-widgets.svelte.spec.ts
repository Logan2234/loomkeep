import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { focusField } from "#lib/test/field.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DividerWidget from "./DividerWidget.svelte";
import FriendsPodiumWidget from "./FriendsPodiumWidget.svelte";
import ListContentWidget from "./ListContentWidget.svelte";
import NoteWidget from "./NoteWidget.svelte";
import OnThisDayWidget from "./OnThisDayWidget.svelte";
import WeekDays from "./WeekDays.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const place = { id: "w1", x: 0, y: 0, w: 6, h: 6 };

beforeEach(() => {
  applyUiVersion(true);
  layout.compact = false;
  auth.user = { id: "u1", username: "logan" } as UserDto;
});
afterEach(() => {
  applyUiVersion(false);
  auth.user = null;
});

describe("friends podium", () => {
  const entry = (username: string, xp: number, rank: number) => ({
    username,
    displayName: `${username} Martin`,
    avatarUrl: null,
    xp,
    rank,
    isViewer: username === "logan",
  });
  const board = () =>
    server.use(
      http.get(apiUrl("/leaderboard"), () =>
        HttpResponse.json({
          entries: [
            entry("alice", 1240, 1),
            entry("logan", 845, 2),
            entry("david", 610, 3),
            entry("emma", 420, 4),
          ],
          viewerOutsideTop: null,
        }),
      ),
    );

  it("says what is missing to pass the one above, beside the steps", async () => {
    board();
    renderWithQuery(FriendsPodiumWidget, {
      widget: { ...place, type: "friendsPodium" },
      size: { width: 560, height: 320 },
    });

    expect(
      await screen.findByText(m.home_podium_gap({ xp: "396", name: "alice" })),
    ).toBeTruthy();
    expect(screen.getByText("emma")).toBeTruthy();
  });

  it("keeps the three steps alone when narrow", async () => {
    board();
    renderWithQuery(FriendsPodiumWidget, {
      widget: { ...place, type: "friendsPodium" },
      size: { width: 271, height: 264 },
    });

    expect(await screen.findByText(m.common_you())).toBeTruthy();
    expect(screen.queryByText("emma")).toBeNull();
  });
});

describe("a list's content", () => {
  const list = (kind: string) =>
    server.use(
      http.get(apiUrl("/lists/me/l1"), () =>
        HttpResponse.json({
          id: "l1",
          title: "Best of",
          kind,
          items: ["Dune", "Arrival"].map((title) => ({
            id: title,
            target: { href: "/app", title, imageUrl: null },
          })),
        }),
      ),
    );
  const render = () =>
    renderWithQuery(ListContentWidget, {
      widget: { ...place, type: "listContent", config: { listId: "l1" } },
      size: { width: 271, height: 264 },
    });

  it("shows the rank of each work of a ranked list", async () => {
    list("RANKED");
    render();

    expect(await screen.findByText(m.home_list_ranked())).toBeTruthy();
    expect(
      screen.getAllByRole("listitem").map((li) => li.textContent?.trim()[0]),
    ).toEqual(["1", "2"]);
  });

  it("gives no rank to a list without an order", async () => {
    list("CLASSIC");
    render();

    expect((await screen.findAllByText("Arrival")).length).toBeGreaterThan(0);
    expect(screen.queryByText("1")).toBeNull();
  });
});

describe("on this day", () => {
  it("asks for several years and names each of them once", async () => {
    let asked: string | null = null;
    const memory = (title: string, date: string) => ({
      domain: "BOOKS",
      title,
      imageUrl: null,
      href: null,
      kind: "finished",
      date,
      count: 1,
    });
    server.use(
      http.get(apiUrl("/stats/on-this-day"), ({ request }) => {
        asked = new URL(request.url).searchParams.get("years");
        return HttpResponse.json([
          memory("Dune", "2025-06-10T12:00:00Z"),
          memory("Emma", "2025-06-11T12:00:00Z"),
          memory("Ulysses", "2023-06-10T12:00:00Z"),
        ]);
      }),
    );
    renderWithQuery(OnThisDayWidget, { size: { width: 271, height: 376 } });

    expect((await screen.findAllByText("Ulysses")).length).toBeGreaterThan(0);
    expect(asked).toBe("5");
    expect(screen.getAllByText("2025")).toHaveLength(1);
    expect(screen.getAllByText("2023")).toHaveLength(1);
  });
});

describe("the week", () => {
  const day = (offset: number) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + offset);
    return date.toISOString();
  };

  const episode = (title: string, offset: number) =>
    ({
      entryId: title,
      mediaItem: { id: title, type: "SERIES", title, coverUrl: null },
      game: null,
      album: null,
      seasonNumber: 1,
      episodeNumber: 2,
      airDate: day(offset),
    }) as never;
  const entries = [episode("Silo", 0), episode("Dark", 1), episode("Lost", 1)];

  it("gathers the releases of a day under its date", () => {
    renderWithQuery(WeekDays, { entries, body: { width: 330, height: 194 } });

    const [today, tomorrow] = screen
      .getAllByRole("listitem")
      .filter((li) => li.querySelector("ul"));
    expect(today.textContent).toContain("Silo");
    expect(tomorrow.textContent).toContain("Dark");
    expect(tomorrow.textContent).toContain("Lost");
  });

  it("lays out the seven days once wide, the empty ones too", () => {
    renderWithQuery(WeekDays, { entries, body: { width: 715, height: 194 } });

    expect(screen.getAllByRole("listitem")).toHaveLength(7);
    expect(screen.getAllByText(m.home_week_nothing())).toHaveLength(5);
  });
});

describe("the note", () => {
  it("takes its first line as a title and saves what is written in it", async () => {
    const widget = {
      ...place,
      type: "note" as const,
      config: { text: "Movie night\nBook the **seats**" },
    };
    auth.user = { ...auth.user!, homeLayout: { widgets: [widget] } } as UserDto;
    let saved: unknown;
    server.use(
      http.put(apiUrl("/users/me/home-layout"), async ({ request }) => {
        saved = await request.json();
        return HttpResponse.json(auth.user);
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(NoteWidget, { widget });

    expect(screen.getByText("Movie night")).toBeTruthy();
    expect(screen.queryByText(/\*\*/)).toBeNull();

    await user.click(screen.getByRole("button", { name: m.home_note_write() }));
    const field = await screen.findByRole("textbox", {
      name: m.home_note_write(),
    });
    await focusField(field);
    await user.type(field, " tonight", { skipClick: true });
    await user.click(screen.getByRole("button", { name: m.common_save() }));

    await waitFor(() =>
      expect(saved).toEqual({
        widgets: [
          { ...widget, config: { text: `${widget.config.text} tonight` } },
        ],
      }),
    );
  });
});

describe("the divider", () => {
  it("names what follows once it has a title, and is a plain rule without", () => {
    const { unmount } = renderWithQuery(DividerWidget, {
      title: " This weekend ",
    });
    expect(screen.getByRole("heading", { name: "This weekend" })).toBeTruthy();
    expect(screen.queryByRole("separator")).toBeNull();
    unmount();

    renderWithQuery(DividerWidget, { title: "" });
    expect(screen.getByRole("separator")).toBeTruthy();
  });
});
