import type { MessageDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { ratingLabel } from "#lib/chat/attachments.js";
import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatMessageItem from "./ChatMessageItem.svelte";

vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  scale: () => ({ duration: 0 }),
}));

const MINE: MessageDto = {
  id: "m1",
  conversationId: "cv1",
  authorId: "me",
  mine: true,
  text: "Carrément, 21h !",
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
  createdAt: "2026-10-09T21:14:00.000Z",
  updatedAt: "2026-10-09T21:14:00.000Z",
};

let deleted = false;
let pinned: string | null = null;
let unreadFrom: string | null = null;

beforeEach(() => {
  deleted = false;
  pinned = null;
  unreadFrom = null;
  layout.compact = false;
  server.use(
    http.delete(apiUrl("/chat/messages/m1"), () => {
      deleted = true;
      return new HttpResponse(null, { status: 204 });
    }),
    http.put(apiUrl("/chat/messages/:id/pin"), ({ params }) => {
      pinned = params.id as string;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(apiUrl("/chat/messages/:id/unread"), ({ params }) => {
      unreadFrom = params.id as string;
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  layout.compact = true;
});

function renderMessage(
  message: MessageDto = MINE,
  onmarkedunread = vi.fn(),
  writable = true,
) {
  renderWithQuery(ChatMessageItem, {
    message,
    onmarkedunread,
    writable,
    endOfGroup: true,
    time: "21:14",
    onedit: vi.fn(),
    onreport: vi.fn(),
  });
}

describe("ChatMessageItem", () => {
  it("shows a deleted message as such at once, and deletes it once the undo toast leaves", async () => {
    const user = userEvent.setup();
    renderMessage();

    await user.click(
      screen.getByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(screen.getByRole("menuitem", { name: m.common_delete() }));
    expect(screen.getByText(m.chat_message_deleted())).toBeTruthy();
    expect(deleted).toBe(false);

    toast.dismiss(toast.items.at(-1)!.id);

    await waitFor(() => expect(deleted).toBe(true));
  });

  it("brings a deleted message back on undo, without deleting it", async () => {
    const user = userEvent.setup();
    renderMessage();

    await user.click(
      screen.getByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(screen.getByRole("menuitem", { name: m.common_delete() }));
    toast.selectAction(toast.items.at(-1)!.id);

    await waitFor(() =>
      expect(screen.queryByText(m.chat_message_deleted())).toBeNull(),
    );
    expect(deleted).toBe(false);
  });

  it("pins a message, and marks the other's unread from there", async () => {
    const user = userEvent.setup();
    const onmarkedunread = vi.fn();
    renderMessage(
      { ...MINE, id: "m2", mine: false, authorId: "lea" },
      onmarkedunread,
    );

    await user.click(
      screen.getByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(screen.getByRole("menuitem", { name: m.chat_pin() }));
    await waitFor(() => expect(pinned).toBe("m2"));

    await user.click(
      screen.getByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: m.chat_mark_unread() }),
    );
    await waitFor(() => expect(unreadFrom).toBe("m2"));
    await waitFor(() => expect(onmarkedunread).toHaveBeenCalled());
  });

  // A pin shows on the message itself, not only in the header's list.
  it("marks a pinned message on its bubble", () => {
    renderMessage({ ...MINE, pinned: true });

    expect(screen.getByRole("img", { name: m.chat_pinned() })).toBeTruthy();
  });

  it("says a forwarded message was forwarded", () => {
    renderMessage({ ...MINE, forwarded: true });

    expect(screen.getByText(m.chat_forwarded())).toBeTruthy();
  });

  // A phone has no hover: a long press opens the same actions in a sheet.
  it("quotes a review, behind a wall when it spoils", async () => {
    const user = userEvent.setup();
    renderMessage({
      ...MINE,
      mine: false,
      text: null,
      review: {
        id: "r1",
        rating: 9.5,
        text: "Le moment où la boucle s'explique.",
        spoiler: true,
        target: {
          title: "Outer Wilds",
          imageUrl: null,
          href: "/app/games/11737",
        },
      },
    });

    expect(screen.queryByText(/la boucle/)).toBe(null);
    expect(
      screen.getByRole("img", {
        name: m.chat_review_rating({ rating: ratingLabel(9.5) }),
      }),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: m.chat_review_spoiler() }),
    );

    expect(screen.getByText(/la boucle/)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Outer Wilds" }).getAttribute("href"),
    ).toBe("/app/games/11737");
    expect(
      screen
        .getByRole("link", { name: m.chat_review_read_full() })
        .getAttribute("href"),
    ).toBe("/app/games/11737#review-r1");
  });

  it("shows a few emoji alone in large, out of the bubble", () => {
    renderMessage({ ...MINE, text: "🔥🔥" });

    const big = screen.getByText("🔥🔥").closest('[class*="text-[2.5rem]"]');
    expect(big).not.toBe(null);
    expect(big?.className).not.toContain("bg-accent/20");
  });

  it("shows a list's first works, the rest counted", () => {
    renderMessage({
      ...MINE,
      text: null,
      list: {
        id: "l1",
        title: "Octobre qui fait peur",
        kind: "RANKED",
        visibility: "FRIENDS",
        itemCount: 13,
        works: ["Hérédité", "The Thing", "Get Out", "Midsommar", "Alien"].map(
          (title) => ({ title, imageUrl: null }),
        ),
        ownerName: "Moi",
        mine: true,
        updatedAt: "2026-10-08T10:00:00.000Z",
      },
    });

    const card = screen.getByRole("link", { name: /Octobre qui fait peur/ });
    expect(card.getAttribute("href")).toBe("/app/lists/l1");
    expect(card.textContent).toContain("+9");
    expect(card.textContent).toContain(m.chat_list_by_you());
  });

  it("says when the list it carried is out of sight", () => {
    renderMessage({ ...MINE, text: null, gone: "list" });

    expect(screen.getByText(m.chat_list_gone())).toBeTruthy();
  });

  it("votes on a poll, and shows who voted what", async () => {
    let voted: unknown = null;
    server.use(
      http.put(apiUrl("/chat/messages/m1/vote"), async ({ request }) => {
        voted = await request.json();
        return HttpResponse.json(MINE);
      }),
    );
    const lea = {
      id: "lea",
      username: "lea",
      displayName: "Léa",
      avatarUrl: null,
      profileAccess: "PUBLIC" as const,
    };
    const user = userEvent.setup();
    renderMessage({
      ...MINE,
      text: null,
      poll: {
        question: "On regarde quoi ?",
        options: [
          {
            id: "o1",
            text: "Severance",
            href: "/app/media/series/95396",
            imageUrl: null,
            voters: [lea],
          },
          {
            id: "o2",
            text: "Un vieux Pixar",
            href: null,
            imageUrl: null,
            voters: [],
          },
        ],
        myVote: null,
      },
    });

    expect(
      screen.getByRole("button", { name: /Severance/ }).textContent,
    ).toContain("100%");
    await user.click(screen.getByRole("button", { name: /Un vieux Pixar/ }));

    await waitFor(() => expect(voted).toEqual({ option: "o2" }));
  });

  it("shows each member's progress through a shared saga", async () => {
    server.use(
      http.get(apiUrl("/chat/messages/m1/saga"), () =>
        HttpResponse.json({
          domain: "GAMES",
          title: "The Witcher",
          works: ["The Witcher", "The Witcher 2", "The Witcher 3"].map(
            (title, i) => ({
              title,
              imageUrl: null,
              href: `/app/games/${i + 1}`,
              upcoming: false,
            }),
          ),
          members: [
            {
              user: {
                id: "me",
                username: "me",
                displayName: "Moi",
                avatarUrl: null,
                profileAccess: "PUBLIC",
              },
              mine: true,
              steps: ["done", "done", "active"],
            },
          ],
        }),
      ),
    );
    renderMessage({
      ...MINE,
      text: null,
      saga: { domain: "GAMES", key: "IGDB:6" },
    });

    expect(await screen.findByText("The Witcher")).toBeTruthy();
    expect(
      screen
        .getByRole("link", {
          name: m.chat_saga_open({ title: "The Witcher 3" }),
        })
        .getAttribute("href"),
    ).toBe("/app/games/3");
    expect(screen.getByText("2/3")).toBeTruthy();
  });

  it("says what a /pick was drawn among", () => {
    renderMessage({
      ...MINE,
      text: null,
      works: [
        {
          kind: "MOVIE",
          title: "Perfect Days",
          imageUrl: null,
          href: "/app/media/movie/976893",
          year: 2023,
          inLibrary: true,
        },
      ],
      pick: { domain: "MEDIA", shared: true, count: 3 },
    });

    expect(
      screen.getByText(m.chat_pick_shared_many({ count: 3 })),
    ).toBeTruthy();
    // The draw is its own card, not also a work card.
    expect(screen.getAllByRole("link", { name: /Perfect Days/ })).toHaveLength(
      1,
    );
  });

  it("lists where a work can be watched, with the members who have each platform", async () => {
    server.use(
      http.get(apiUrl("/chat/messages/m1/where"), () =>
        HttpResponse.json({
          region: "FR",
          offers: [
            {
              provider: { id: 381, name: "Canal+", logoUrl: null },
              kind: "flatrate",
              members: [
                {
                  id: "lea",
                  username: "lea",
                  displayName: "Léa",
                  avatarUrl: null,
                  profileAccess: "PUBLIC",
                },
              ],
            },
            {
              provider: { id: 119, name: "Prime Video", logoUrl: null },
              kind: "rent",
              members: [],
            },
          ],
          link: "https://www.themoviedb.org/movie/693134/watch?locale=FR",
        }),
      ),
    );
    renderMessage({
      ...MINE,
      text: null,
      works: [
        {
          kind: "MOVIE",
          title: "Dune : Deuxième partie",
          imageUrl: null,
          href: "/app/media/movie/693134",
          year: 2024,
          inLibrary: false,
        },
      ],
      where: true,
    });

    expect(await screen.findByText("Canal+")).toBeTruthy();
    expect(screen.getByText(m.media_rent())).toBeTruthy();
    expect(screen.getByTitle("Léa")).toBeTruthy();
    expect(
      screen.getByText(m.media_watch_attribution({ region: "FR" })),
    ).toBeTruthy();
  });

  it("still offers copy and forward on my message in a read-only conversation", async () => {
    layout.compact = true;
    renderMessage(MINE, vi.fn(), false);

    await fireEvent.pointerDown(screen.getByText(MINE.text!), {
      pointerType: "touch",
    });

    expect(
      await screen.findByRole("menuitem", { name: m.chat_copy_text() }),
    ).toBeTruthy();
    expect(
      screen.getByRole("menuitem", { name: m.chat_forward_ellipsis() }),
    ).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: m.common_edit() })).toBe(
      null,
    );
  });

  it("opens the actions on a long press on a phone", async () => {
    layout.compact = true;
    renderMessage();

    expect(
      screen.queryByRole("button", { name: m.common_more_actions() }),
    ).toBe(null);
    await fireEvent.pointerDown(screen.getByText("Carrément, 21h !"), {
      pointerType: "touch",
    });

    expect(
      await screen.findByRole("menuitem", { name: m.common_edit() }),
    ).toBeTruthy();
  });

  it("answers from the pill and shows what a reply quotes", async () => {
    const user = userEvent.setup();
    const onreply = vi.fn();
    const onquote = vi.fn();
    renderWithQuery(ChatMessageItem, {
      message: {
        ...MINE,
        replyTo: {
          id: "m0",
          mine: false,
          deleted: false,
          spoiler: true,
          text: null,
          attachment: null,
          title: null,
          imageUrl: null,
        },
      },
      peerName: "Léa",
      writable: true,
      endOfGroup: true,
      time: "21:14",
      onedit: vi.fn(),
      onreport: vi.fn(),
      onreply,
      onquote,
    });

    await user.click(screen.getByRole("button", { name: m.common_reply() }));
    expect(onreply).toHaveBeenCalled();

    const quote = screen.getByRole("button", { name: m.chat_quote_open() });
    expect(quote.textContent).toContain("Léa");
    expect(quote.textContent).toContain(m.chat_quote_spoiler());
    await user.click(quote);
    expect(onquote).toHaveBeenCalledWith("m0");
  });

  it("puts a heart on a message tapped twice", async () => {
    layout.compact = true;
    let emote: string | null = null;
    server.use(
      http.put(apiUrl("/chat/messages/m1/reaction"), async ({ request }) => {
        emote = ((await request.json()) as { emote: string }).emote;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderMessage();
    const bubble = screen.getByText("Carrément, 21h !");

    for (let tap = 0; tap < 2; tap++) {
      await fireEvent.pointerDown(bubble, { pointerType: "touch" });
      await fireEvent.pointerUp(bubble, { pointerType: "touch" });
    }

    await waitFor(() => expect(emote).toBe("LOVE"));
  });

  it.each([
    [
      "a deleted message",
      { deleted: true, text: null },
      m.chat_message_deleted(),
    ],
    ["a spoiler", { spoiler: true }, m.chat_quote_spoiler()],
    ["a card", { attachment: "work", title: "Severance" }, "Severance"],
    [
      "a poll",
      { attachment: "poll", title: "Quoi ce soir ?" },
      "Quoi ce soir ?",
    ],
    ["a review", { attachment: "review" }, m.chat_quote_review()],
    ["a list", { attachment: "list" }, m.chat_quote_list()],
    ["a saga", { attachment: "saga" }, m.chat_quote_saga()],
    ["nothing readable", {}, m.chat_quote_message()],
  ] as const)("quotes %s by what it is", (_, quote, shown) => {
    renderWithQuery(ChatMessageItem, {
      message: {
        ...MINE,
        replyTo: {
          id: "m0",
          mine: true,
          deleted: false,
          spoiler: false,
          text: null,
          attachment: null,
          title: null,
          imageUrl: null,
          ...quote,
        },
      },
      writable: true,
      endOfGroup: true,
      time: "21:14",
      onedit: vi.fn(),
      onreport: vi.fn(),
    });

    const button = screen.getByRole("button", { name: m.chat_quote_open() });
    expect(button.textContent).toContain(m.common_you());
    expect(button.textContent).toContain(shown);
  });

  it("answers from the menu on a phone", async () => {
    layout.compact = true;
    const onreply = vi.fn();
    renderWithQuery(ChatMessageItem, {
      message: MINE,
      writable: true,
      endOfGroup: true,
      time: "21:14",
      onedit: vi.fn(),
      onreport: vi.fn(),
      onreply,
    });

    await fireEvent.pointerDown(screen.getByText("Carrément, 21h !"), {
      pointerType: "touch",
    });
    await userEvent.click(
      // The "new" badge is part of its name for a few weeks.
      await screen.findByRole("menuitem", {
        name: new RegExp(`^${m.common_reply()}`),
      }),
    );

    expect(onreply).toHaveBeenCalledWith(MINE);
  });
});

describe("the V2's cards", () => {
  const SEVERANCE = {
    kind: "SERIES",
    title: "Severance",
    imageUrl: null,
    href: "/app/media/series/95396",
    year: 2022,
    inLibrary: false,
    senderRating: 9.5,
  } as const;
  const received: MessageDto = {
    ...MINE,
    mine: false,
    authorId: "u2",
    text: null,
  };

  function renderV2(message: MessageDto) {
    applyUiVersion(true);
    renderWithQuery(ChatMessageItem, {
      message,
      writable: true,
      endOfGroup: true,
      time: "21:14",
      peerName: "Alice Martin",
      onedit: vi.fn(),
      onreport: vi.fn(),
    });
  }

  afterEach(() => {
    applyUiVersion(false);
    auth.user = null;
  });

  it("says a quoted review's rating to a screen reader", () => {
    renderV2({
      ...received,
      review: {
        id: "r1",
        rating: 9.5,
        text: "The loop explains itself.",
        spoiler: false,
        target: {
          title: "Outer Wilds",
          imageUrl: null,
          href: "/app/games/11737",
        },
      },
    });

    expect(
      screen.getByRole("img", {
        name: m.chat_review_rating({ rating: ratingLabel(9.5) }),
      }),
    ).toBeTruthy();
  });

  it("says who recommends a work, and what they rated it", () => {
    renderV2({ ...received, works: [SEVERANCE] });

    expect(screen.getByText(m.chat_reco_from({ name: "Alice" }))).toBeTruthy();
    expect(screen.getByText("9.5")).toBeTruthy();
  });

  it("doesn't call a pasted link a recommendation", () => {
    renderV2({
      ...received,
      text: "https://www.themoviedb.org/tv/95396",
      works: [SEVERANCE],
    });

    expect(screen.queryByText(m.chat_reco_from({ name: "Alice" }))).toBeNull();
  });

  it("keeps a spoiler's words out of the page until read, and hides them again", async () => {
    const user = userEvent.setup();
    renderV2({ ...received, text: "Richie leaves", spoiler: true });
    expect(document.body.textContent).not.toContain("Richie");

    await user.click(
      screen.getByRole("button", { name: m.chat_spoiler_touch() }),
    );
    expect(await screen.findByText("Richie leaves")).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: m.chat_spoiler_hide() }),
    );
    await waitFor(() =>
      expect(document.body.textContent).not.toContain("Richie"),
    );
  });

  it("answers first with the service both members have", async () => {
    auth.user = { id: "me" } as UserDto;
    const member = (id: string, displayName: string) => ({
      id,
      username: id,
      displayName,
      avatarUrl: null,
    });
    const offer = (id: number, name: string, members: object[]) => ({
      provider: { id, name, logoUrl: null },
      kind: "flatrate",
      members,
    });
    server.use(
      http.get(apiUrl("/chat/messages/:id/where"), () =>
        HttpResponse.json({
          region: "FR",
          link: null,
          offers: [
            offer(1, "Max", [member("u2", "Alice Martin")]),
            offer(2, "Netflix", [
              member("me", "Logan"),
              member("u2", "Alice Martin"),
            ]),
          ],
        }),
      ),
    );
    renderV2({ ...received, where: true, works: [SEVERANCE] });

    expect(
      await screen.findByText(
        m.chat_where_both({ name: "Alice", service: "Netflix" }),
      ),
    ).toBeTruthy();
    expect(screen.getByText(m.chat_where_has({ name: "Alice" }))).toBeTruthy();
  });

  it("says where each member is in a saga", async () => {
    const work = (title: string) => ({
      title,
      imageUrl: null,
      href: null,
      upcoming: false,
    });
    const at = (
      id: string,
      displayName: string,
      mine: boolean,
      steps: string[],
    ) => ({
      user: { id, username: id, displayName, avatarUrl: null },
      mine,
      steps,
    });
    server.use(
      http.get(apiUrl("/chat/messages/:id/saga"), () =>
        HttpResponse.json({
          domain: "MEDIA",
          title: "Dune",
          works: [work("Dune"), work("Dune: Part Two")],
          members: [
            at("me", "Logan", true, ["done", "none"]),
            at("u2", "Alice Martin", false, ["done", "done"]),
          ],
        }),
      ),
    );
    renderV2({ ...received, saga: { domain: "MEDIA", key: "TMDB:1" } });

    expect(await screen.findByText(m.chat_saga_you_at({ n: 1 }))).toBeTruthy();
    expect(
      screen.getByText(m.chat_saga_they_all({ name: "Alice" })),
    ).toBeTruthy();
  });
});
