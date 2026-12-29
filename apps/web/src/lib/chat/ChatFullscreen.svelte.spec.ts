import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatFullscreen from "./ChatFullscreen.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));
vi.mock("#lib/realtime/socket.js", () => ({
  socket: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
  onRealtimeEvent: () => () => {},
}));

const list = () =>
  screen.queryByRole("complementary", { name: m.chat_conversations() });

function roomIs(width: number) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
}

describe("ChatFullscreen", () => {
  const compact = layout.compact;
  beforeEach(() => {
    layout.compact = false;
    server.use(
      http.get(apiUrl("/chat/conversations"), () =>
        HttpResponse.json({ items: [], hasMore: false }),
      ),
      http.get(apiUrl("/chat/threads"), () => HttpResponse.json([])),
      http.get(apiUrl("/chat/conversations/cv1"), () =>
        HttpResponse.json({ code: "x" }, { status: 404 }),
      ),
      http.get(apiUrl("/chat/conversations/cv1/messages"), () =>
        HttpResponse.json({ items: [], hasMore: false }),
      ),
      http.get(apiUrl("/chat/conversations/cv1/pins"), () =>
        HttpResponse.json([]),
      ),
    );
  });
  afterEach(() => {
    layout.compact = compact;
    vi.restoreAllMocks();
  });

  it("gives the conversation the whole width of a tablet", async () => {
    roomIs(704);
    renderWithQuery(ChatFullscreen, { conversationId: "cv1" });
    expect(await screen.findByRole("main")).toBeTruthy();
    expect(list()).toBeNull();
  });

  it("shows the list alone while no conversation is open", async () => {
    roomIs(704);
    renderWithQuery(ChatFullscreen, { conversationId: null });
    expect(list()).toBeTruthy();
    expect(screen.queryByRole("main")).toBeNull();
  });

  it("shows both on a computer", async () => {
    roomIs(778);
    renderWithQuery(ChatFullscreen, { conversationId: "cv1" });
    expect(await screen.findByRole("main")).toBeTruthy();
    expect(list()).toBeTruthy();
  });
});
