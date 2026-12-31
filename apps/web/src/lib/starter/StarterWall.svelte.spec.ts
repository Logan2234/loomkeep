import type { StarterCardDto } from "#lib/api/generated/contracts.js";
import { SIDEWAYS_PHONE_QUERY } from "#lib/constants/media-queries.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import StarterWall from "./StarterWall.svelte";

const card = (sourceId: string, title: string): StarterCardDto => ({
  kind: "MOVIE",
  sourceId,
  title,
  year: 2010,
  coverUrl: null,
  creator: null,
});

function stubDeck({ slowAnswers = false, finished = [0, 4] } = {}) {
  const writes: { path: string; body: unknown }[] = [];
  let lots = 0;
  server.use(
    http.get(apiUrl("/starter/GAMES"), () =>
      HttpResponse.json({
        cards: [{ ...card("g1", "Portal"), kind: "GAME" }],
        lotsFinished: 0,
      }),
    ),
    http.get(apiUrl("/starter/MEDIA"), () => {
      lots++;
      return HttpResponse.json({
        cards: [
          card(`${lots}1`, `Inception ${lots}`),
          card(`${lots}2`, "Parasite"),
        ],
        lotsFinished: finished[Math.min(lots, finished.length) - 1],
      });
    }),
    http.post(apiUrl("/starter/answers"), async ({ request }) => {
      if (slowAnswers) await new Promise((r) => setTimeout(r, 150));
      writes.push({ path: "answer", body: await request.json() });
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(apiUrl("/starter/MEDIA/lots"), () => {
      writes.push({ path: "lot", body: null });
      return HttpResponse.json({ lotsFinished: 1 });
    }),
    http.post(apiUrl("/starter/answers/undo"), async ({ request }) => {
      writes.push({ path: "undo", body: await request.json() });
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { writes, lots: () => lots };
}

describe("StarterWall", () => {
  it("says the catalog is down, and deals once it is back", async () => {
    stubDeck();
    server.use(
      http.get(
        apiUrl("/starter/MEDIA"),
        () =>
          HttpResponse.json({ code: "PROVIDER_UNAVAILABLE" }, { status: 502 }),
        { once: true },
      ),
    );
    renderWithQuery(StarterWall, { onfinish: vi.fn() });

    await userEvent.click(
      await screen.findByRole("button", { name: m.common_retry() }),
    );
    expect(await screen.findByText("Inception 1")).toBeTruthy();
  });

  it("adds a work seen, then takes it back after the answer landed", async () => {
    const { writes } = stubDeck();
    renderWithQuery(StarterWall, { onfinish: vi.fn() });

    expect(await screen.findByText("Inception 1")).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: new RegExp(m.starter_seen_media()) }),
    );
    expect(
      await screen.findByText(m.starter_progress({ count: 1, total: 2 })),
    ).toBeTruthy();

    await userEvent.click(
      await screen.findByRole("button", { name: m.starter_undo() }),
    );

    await waitFor(() =>
      expect(writes).toEqual([
        {
          path: "answer",
          body: {
            kind: "MOVIE",
            sourceId: "11",
            answer: "SEEN",
            favorite: false,
          },
        },
        { path: "undo", body: { kind: "MOVIE", sourceId: "11" } },
      ]),
    );
  });

  it("sums up the lot, then deals another", async () => {
    const deck = stubDeck();
    const onfinish = vi.fn();
    renderWithQuery(StarterWall, { onfinish });

    await screen.findByText("Inception 1");
    await userEvent.click(
      screen.getByRole("button", { name: m.starter_want_media() }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: m.starter_skip_media() }),
    );

    expect(
      await screen.findByRole("heading", { name: m.starter_done_title() }),
    ).toBeTruthy();

    await waitFor(() =>
      expect(deck.writes.map((w) => w.path)).toContain("lot"),
    );

    // The next lot is on its way before the user asks for it.
    await waitFor(() => expect(deck.lots()).toBe(2));
    await userEvent.click(
      screen.getByRole("button", { name: m.starter_another() }),
    );
    expect(await screen.findByText("Inception 2")).toBeTruthy();
    expect(deck.lots()).toBe(2);

    await userEvent.click(
      screen.getByRole("button", { name: m.starter_want_media() }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: m.starter_skip_media() }),
    );
    // The fifth lot of the domain wears the silver frame.
    expect(
      await screen.findByRole("heading", {
        name: m.starter_rank_media_silver(),
      }),
    ).toBeTruthy();
    await userEvent.click(
      await screen.findByRole("button", { name: m.starter_finish() }),
    );
    expect(onfinish).toHaveBeenCalled();
  });

  it("deals a fresh lot when the user comes back to a domain", async () => {
    const deck = stubDeck();
    renderWithQuery(StarterWall, { onfinish: vi.fn() });

    await screen.findByText("Inception 1");
    await userEvent.click(screen.getByRole("tab", { name: m.common_Games() }));
    await screen.findByText("Portal");
    await userEvent.click(screen.getByRole("tab", { name: m.common_Media() }));

    expect(await screen.findByText("Inception 2")).toBeTruthy();
    expect(deck.lots()).toBe(2);
  });

  it("sends an answer again after taking it back, while the first is in flight", async () => {
    const { writes } = stubDeck({ slowAnswers: true });
    renderWithQuery(StarterWall, { onfinish: vi.fn() });

    await screen.findByText("Inception 1");
    const seen = () =>
      screen.getByRole("button", { name: new RegExp(m.starter_seen_media()) });
    await userEvent.click(seen());
    await userEvent.click(
      await screen.findByRole("button", { name: m.starter_undo() }),
    );
    await screen.findByText(m.starter_progress({ count: 0, total: 2 }));
    await userEvent.click(seen());

    await waitFor(
      () =>
        expect(writes.map((w) => w.path)).toEqual(["answer", "undo", "answer"]),
      { timeout: 2000 },
    );
  });

  it("names the frame a lot earns in its recap", async () => {
    stubDeck({ finished: [1] });
    renderWithQuery(StarterWall, { onfinish: vi.fn() });

    await screen.findByText("Inception 1");
    await userEvent.click(
      screen.getByRole("button", { name: m.starter_skip_media() }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: m.starter_skip_media() }),
    );

    expect(
      await screen.findByRole("heading", {
        name: m.starter_rank_media_bronze(),
      }),
    ).toBeTruthy();
  });

  it("deals again when the page is opened again", async () => {
    const deck = stubDeck();
    const { client, unmount } = renderWithQuery(StarterWall, {
      onfinish: vi.fn(),
    });
    await screen.findByText("Inception 1");
    await userEvent.click(
      screen.getByRole("button", { name: m.starter_want_media() }),
    );
    unmount();

    renderWithQuery(StarterWall, { onfinish: vi.fn() }, client);
    expect(await screen.findByText("Inception 2")).toBeTruthy();
    expect(deck.lots()).toBe(2);
  });

  it("sums the lot up in a sentence, the title beside the card", async () => {
    stubDeck();
    renderWithQuery(StarterWall, { aside: true, onfinish: vi.fn() });

    expect(
      await screen.findByRole("heading", { name: "Inception 1" }),
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: m.starter_want_media() }),
    );
    expect(
      await screen.findByRole("heading", { name: "Parasite" }),
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: m.starter_skip_media() }),
    );

    await screen.findByRole("heading", { name: m.starter_done_title() });
    expect(
      screen.getByText(
        `0 ${m.starter_tally_seen_media()}, 1 ${m.starter_tally_want_media()}. ${m.starter_next_bronze({ lot: 3 })}.`,
      ),
    ).toBeTruthy();
  });

  it("names the work beside the card on a phone on its side", async () => {
    const real = window.matchMedia.bind(window);
    const spy = vi.spyOn(window, "matchMedia").mockImplementation((query) => {
      const list = real(query);
      if (query.includes(SIDEWAYS_PHONE_QUERY))
        Object.defineProperty(list, "matches", { value: true });
      return list;
    });
    stubDeck();
    renderWithQuery(StarterWall, { onfinish: vi.fn() });

    expect(
      await screen.findByRole("heading", { name: "Inception 1" }),
    ).toBeTruthy();
    spy.mockRestore();
  });
});
