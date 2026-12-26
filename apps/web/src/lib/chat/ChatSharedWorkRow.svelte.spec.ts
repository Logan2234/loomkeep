import type {
  ConversationWorkDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import QueryHarness from "#lib/test/QueryHarness.svelte";
import { QueryClient } from "@tanstack/svelte-query";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import ChatSharedWorkRow from "./ChatSharedWorkRow.svelte";

const OUTER_WILDS: ConversationWorkDto = {
  kind: "GAME",
  title: "Outer Wilds",
  imageUrl: null,
  href: "/app/games/11737",
  year: 2019,
  inLibrary: false,
  messageId: "m1",
  sharedAt: "2026-10-08T10:00:00.000Z",
  mine: false,
};

// A list item: "Œuvres partagées" renders it in a <ul>.
function renderRow(work: ConversationWorkDto) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return render(QueryHarness, {
    props: {
      client,
      component: ChatSharedWorkRow,
      props: { work, peerName: "Léa" },
    },
    target: document.body.appendChild(document.createElement("ul")),
  });
}

afterEach(() => {
  auth.user = null;
});

describe("ChatSharedWorkRow", () => {
  it("links to the work and says who shared it", () => {
    auth.user = { enabledDomains: ["GAMES"] } as unknown as UserDto;
    renderRow(OUTER_WILDS);

    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/app/games/11737",
    );
    expect(screen.getByRole("listitem").textContent).toContain("Léa");
  });

  it("warns instead of linking when the work's domain is off", () => {
    auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
    renderRow(OUTER_WILDS);

    expect(screen.queryByRole("link")).toBe(null);
    expect(
      screen.getByRole("img", {
        name: m.common_work_domain_off({ domain: m.common_Games() }),
      }),
    ).toBeTruthy();
  });

  it("shows a removed work without a link or an Add", () => {
    auth.user = { enabledDomains: ["GAMES"] } as unknown as UserDto;
    renderRow({ ...OUTER_WILDS, removed: true });

    expect(screen.getByText("Outer Wilds")).toBeTruthy();
    expect(screen.getByText(m.chat_work_removed())).toBeTruthy();
    expect(screen.queryByRole("link")).toBe(null);
    expect(
      screen.queryByRole("button", {
        name: m.chat_work_add({ title: "Outer Wilds" }),
      }),
    ).toBe(null);
  });
});

describe("ChatSharedWorkRow", () => {
  it("starts a work in its domain's words, then marks it as tracked", async () => {
    server.use(
      http.put(apiUrl("/games"), () =>
        HttpResponse.json({ id: "entry-1", game: { id: "game-1" } }),
      ),
    );
    auth.user = { enabledDomains: ["GAMES"] } as unknown as UserDto;
    renderRow(OUTER_WILDS);

    expect(
      screen.getByText(m.chat_shared_by({ name: "Léa", date: "October 8" })),
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", {
        name: `${m.game_status_backlog()}, Outer Wilds`,
      }),
    );

    expect(
      await screen.findByRole("img", { name: m.chat_work_in_library() }),
    ).toBeTruthy();
  });
});
