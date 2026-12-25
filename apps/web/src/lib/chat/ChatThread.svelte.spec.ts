import type {
  ConversationDto,
  MessageDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import QueryHarness from "#lib/test/QueryHarness.svelte";
import { renderWithQuery } from "#lib/test/render.js";
import { render, screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatThread from "./ChatThread.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));
vi.mock("#lib/realtime/socket.js", () => ({
  socket: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
  onRealtimeEvent: () => () => {},
}));
vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  fly: () => ({ duration: 0 }),
  scale: () => ({ duration: 0 }),
  slide: () => ({ duration: 0 }),
}));

const message = (id: string, at: string): MessageDto => ({
  id,
  conversationId: "cv1",
  authorId: "lea",
  mine: false,
  text: `Message ${id}`,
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
  createdAt: at,
  updatedAt: at,
});

const MESSAGES = [
  message("m1", "2026-10-09T20:00:00.000Z"),
  message("m2", "2026-10-09T21:00:00.000Z"),
];

const CONVERSATION: ConversationDto = {
  id: "cv1",
  peer: {
    id: "lea",
    username: "lea",
    displayName: "Léa",
    avatarUrl: null,
    profileAccess: "PUBLIC",
  },
  readOnly: null,
  peerOnline: null,
  peerLastReadAt: null,
  lastMessage: MESSAGES[1],
  unread: 1,
  lastReadAt: "2026-10-09T20:30:00.000Z",
  muted: false,
  pinned: false,
  lastMessageAt: MESSAGES[1].createdAt,
};

let reads = 0;

beforeEach(() => {
  reads = 0;
  layout.compact = false;
  server.use(
    http.get(apiUrl("/chat/conversations/cv1"), () =>
      HttpResponse.json(CONVERSATION),
    ),
    http.get(apiUrl("/chat/conversations/cv1/messages"), () =>
      HttpResponse.json({ items: [...MESSAGES].reverse(), hasMore: false }),
    ),
    http.get(apiUrl("/chat/conversations/cv1/pins"), () =>
      HttpResponse.json([]),
    ),
    http.post(apiUrl("/chat/conversations/cv1/read"), () => {
      reads += 1;
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(apiUrl("/chat/unread"), () =>
      HttpResponse.json({ count: 0, works: 0 }),
    ),
  );
});

afterEach(() => applyUiVersion(false));

describe("ChatThread", () => {
  it("answers a message from its button, then lets go of the reply", async () => {
    layout.compact = false;
    const user = userEvent.setup();
    renderWithQuery(ChatThread, { conversationId: "cv1", mode: "panel" });
    await screen.findByText("Message m2");

    await user.click(
      screen.getAllByRole("button", { name: m.common_reply() }).at(-1)!,
    );

    const label = await screen.findByText(m.chat_replying_to({ name: "Léa" }));
    expect(label).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: m.chat_reply_cancel() }),
    );
    await waitFor(() =>
      expect(screen.queryByText(m.chat_replying_to({ name: "Léa" }))).toBe(
        null,
      ),
    );
    layout.compact = true;
  });

  it("doesn't call the peer a deleted account while loading", async () => {
    renderWithQuery(ChatThread, { conversationId: "cv1", mode: "sheet" });

    expect(screen.queryByText(m.chat_deleted_account())).toBeNull();
    expect(await screen.findByRole("link", { name: "Léa" })).toBeTruthy();
  });

  it('drops the "new" line once the conversation was read and reopened', async () => {
    const props = { conversationId: "cv1", mode: "panel" as const };
    const first = renderWithQuery(ChatThread, props);

    expect(
      await screen.findByRole("separator", { name: m.chat_unread_from_here() }),
    ).toBeTruthy();
    await waitFor(() => expect(reads).toBe(1));
    first.unmount();

    render(QueryHarness, {
      props: { client: first.client, component: ChatThread, props },
    });

    await screen.findByText("Message m2");
    await waitFor(() => expect(reads).toBe(2));
    expect(
      screen.queryByRole("separator", { name: m.chat_unread_from_here() }),
    ).toBe(null);
  });

  // Marked unread, left and reopened: it reads again, from the line.
  it("reads a conversation marked unread once it's reopened", async () => {
    const mine = { ...message("m3", "2026-10-09T22:00:00.000Z"), mine: true };
    server.use(
      http.get(apiUrl("/chat/conversations/cv1"), () =>
        HttpResponse.json({
          ...CONVERSATION,
          lastMessage: mine,
          unread: 0,
          lastReadAt: mine.createdAt,
        }),
      ),
      http.get(apiUrl("/chat/conversations/cv1/messages"), () =>
        HttpResponse.json({
          items: [mine, ...[...MESSAGES].reverse()],
          hasMore: false,
        }),
      ),
      http.post(
        apiUrl("/chat/messages/m2/unread"),
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    const user = userEvent.setup();
    const props = { conversationId: "cv1", mode: "panel" as const };
    const first = renderWithQuery(ChatThread, props);

    await screen.findByText("Message m2");
    const bubble = screen
      .getByText("Message m2")
      .closest<HTMLElement>("[data-message-id]")!;
    await user.click(
      within(bubble).getByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: m.chat_mark_unread() }),
    );
    await screen.findByRole("separator", { name: m.chat_unread_from_here() });
    expect(reads).toBe(0);
    first.unmount();

    render(QueryHarness, {
      props: { client: first.client, component: ChatThread, props },
    });

    expect(
      await screen.findByRole("separator", { name: m.chat_unread_from_here() }),
    ).toBeTruthy();
    await waitFor(() => expect(reads).toBe(1));
  });
});

describe("the V2's pinned message", () => {
  const pinned = (count: number) =>
    server.use(
      http.get(apiUrl("/chat/conversations/cv1/pins"), () =>
        HttpResponse.json(
          MESSAGES.slice(0, count).map((pin) => ({
            ...pin,
            text: `Pinned ${pin.id}`,
            pinned: true,
          })),
        ),
      ),
    );

  it("shows under the name, and unpins from there when it's alone", async () => {
    applyUiVersion(true);
    pinned(1);
    let unpinned = 0;
    server.use(
      http.delete(apiUrl("/chat/messages/m1/pin"), () => {
        unpinned += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithQuery(ChatThread, { conversationId: "cv1", mode: "panel" });

    await screen.findByText("Pinned m1");
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: m.chat_unpin() }));
    await waitFor(() => expect(unpinned).toBe(1));
  });

  it("opens the list of them when there are several", async () => {
    applyUiVersion(true);
    pinned(2);
    renderWithQuery(ChatThread, { conversationId: "cv1", mode: "panel" });

    expect(await screen.findByText(m.chat_pins_of({ count: 2 }))).toBeTruthy();
    expect(screen.queryByText("Pinned m2")).toBeNull();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: m.chat_pins({ count: 2 }) }));
    expect(await screen.findByText("Pinned m2")).toBeTruthy();
  });
});
