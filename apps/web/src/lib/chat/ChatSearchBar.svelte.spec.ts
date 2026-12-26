import { searchMessages } from "#lib/api/chat.js";
import type { MessageDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import ChatSearchBar from "./ChatSearchBar.svelte";
import { messageHit } from "./conversation-presentation";

vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  slide: () => ({ duration: 0 }),
}));

const FOUND = {
  id: "m7",
  conversationId: "cv1",
  authorId: "lea",
  mine: false,
  text: "Helly reste, **forcément**",
  spoiler: false,
  edited: false,
  deleted: false,
  deletedByAdmin: false,
  reactions: [],
  myReaction: null,
  works: [],
  review: null,
  list: null,
  gone: null,
  poll: null,
  saga: null,
  pick: null,
  where: false,
  pinned: false,
  forwarded: false,
  replyTo: null,
  createdAt: "2026-10-07T10:00:00.000Z",
  updatedAt: "2026-10-07T10:00:00.000Z",
} satisfies MessageDto;

describe("ChatSearchBar", () => {
  it("says how many it found and marks the words, in the V2", async () => {
    applyUiVersion(true);
    server.use(
      http.get(apiUrl("/chat/conversations/cv1/search"), () =>
        HttpResponse.json([FOUND]),
      ),
    );
    const { container } = renderWithQuery(ChatSearchBar, {
      key: (query) => ["search", query],
      search: (query) =>
        searchMessages("cv1", query).then((found) =>
          found.map((message) => messageHit(message, null, "Léa")),
        ),
      onpick: vi.fn(),
      onclose: vi.fn(),
    });

    await userEvent.type(screen.getByRole("textbox"), "helly");

    expect(
      await screen.findByText(m.chat_search_found_one({ count: 1 })),
    ).toBeTruthy();
    expect(container.querySelector("mark")?.textContent).toBe("Helly");
    applyUiVersion(false);
  });

  it("searches the conversation and hands back the message picked", async () => {
    let asked = "";
    server.use(
      http.get(apiUrl("/chat/conversations/cv1/search"), ({ request }) => {
        asked = new URL(request.url).searchParams.get("q") ?? "";
        return HttpResponse.json([FOUND]);
      }),
    );
    const onpick = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(ChatSearchBar, {
      key: (query) => ["search", query],
      search: (query) =>
        searchMessages("cv1", query).then((found) =>
          found.map((message) => messageHit(message, null, "Léa")),
        ),
      onpick,
      onclose: vi.fn(),
    });

    await user.type(
      screen.getByRole("textbox", { name: m.chat_search_messages() }),
      "helly",
    );
    await user.click(
      await screen.findByRole("button", { name: /Helly reste, forcément/ }),
    );

    expect(asked).toBe("helly");
    expect(onpick).toHaveBeenCalledWith("m7");
  });
});
