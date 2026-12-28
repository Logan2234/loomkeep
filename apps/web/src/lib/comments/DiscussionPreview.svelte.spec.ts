import type { CommentDto } from "#lib/api/generated/contracts.js";
import { chat } from "#lib/chat/chat.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DiscussionPreview from "./DiscussionPreview.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("#lib/realtime/socket.js", () => ({
  joinRealtimeRoom: () => () => {},
  onRealtimeEvent: () => () => {},
}));
vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  scale: () => ({ duration: 0 }),
}));

function comment(id: string, over: Partial<CommentDto> = {}): CommentDto {
  return {
    id,
    targetType: "MEDIA",
    targetId: "m1",
    parentId: null,
    text: `Texte ${id}`,
    deleted: false,
    deletedByAdmin: false,
    edited: false,
    spoilerTag: false,
    masked: false,
    createdAt: "2026-10-09T21:14:00.000Z",
    updatedAt: "2026-10-09T21:14:00.000Z",
    author: {
      id: `u-${id}`,
      username: `user${id}`,
      displayName: `Auteur ${id}`,
      avatarUrl: null,
    } as CommentDto["author"],
    mentions: [],
    reactions: [],
    myReaction: null,
    replies: [],
    replyCount: 0,
    ...over,
  };
}

function discussion(items: CommentDto[]) {
  server.use(
    http.get(apiUrl("/comments/MEDIA/m1/count"), () =>
      HttpResponse.json({ count: items.filter((c) => !c.deleted).length }),
    ),
    http.get(apiUrl("/comments/MEDIA/m1"), () =>
      HttpResponse.json({ items, hasMore: false }),
    ),
  );
}

function renderPreview(
  props: { finished?: boolean; canParticipate?: boolean } = {},
) {
  renderWithQuery(DiscussionPreview, {
    targetType: "MEDIA",
    targetId: "m1",
    title: "Dune",
    canParticipate: true,
    finished: false,
    ...props,
  });
}

const walls = () =>
  screen.queryAllByRole("button", {
    name: new RegExp(m.chat_spoiler_reveal()),
  });

beforeEach(() => {
  appConfig.chatEnabled = true;
});

afterEach(() => {
  appConfig.chatEnabled = false;
  chat.close();
  chat.activeWork = null;
});

describe("DiscussionPreview", () => {
  it("holds its place with a loader until the discussion answers", async () => {
    server.use(
      http.get(apiUrl("/comments/MEDIA/m1/count"), () => new Promise(() => {})),
      http.get(apiUrl("/comments/MEDIA/m1"), () => new Promise(() => {})),
    );
    renderPreview();

    expect(
      await screen.findByRole("heading", {
        name: new RegExp(m.comments_discussion()),
      }),
    ).toBeTruthy();
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByRole("button")).toBe(null);
  });

  it("shows three comments, hidden until tapped while the work isn't finished", async () => {
    discussion([
      comment("0", { deleted: true, text: null }),
      comment("1"),
      comment("2"),
      comment("3"),
      comment("4"),
    ]);
    renderPreview();

    expect(await screen.findByText("Auteur 3")).toBeTruthy();
    expect(screen.queryByText("Auteur 4")).toBe(null);
    expect(screen.queryByText("Auteur 0")).toBe(null);
    expect(walls()).toHaveLength(3);

    await userEvent.click(walls()[0]);

    expect(walls()).toHaveLength(2);
    expect(chat.open).toBe(false);
  });

  it("shows them to someone who finished the work", async () => {
    discussion([comment("1"), comment("2", { masked: true })]);
    renderPreview({ finished: true });
    await screen.findByText("Auteur 1");

    // The default preference shows everything to someone who finished.
    expect(walls()).toHaveLength(0);
  });

  it("joins the discussion, or only reads it outside the library", async () => {
    discussion([comment("1")]);
    renderPreview({ canParticipate: false });

    await userEvent.click(
      await screen.findByRole("button", { name: m.comments_read_discussion() }),
    );

    expect(chat.activeWork).toMatchObject({ targetId: "m1" });
  });

  it("offers to start an empty discussion", async () => {
    discussion([]);
    renderPreview();

    expect(
      await screen.findByRole("button", {
        name: m.comments_start_discussion(),
      }),
    ).toBeTruthy();
    expect(screen.getByText(m.comments_none_yet())).toBeTruthy();
  });
  it("has nowhere to go outside the library when nobody wrote", async () => {
    discussion([]);
    renderPreview({ canParticipate: false });

    expect(
      await screen.findByText(m.comments_track_to_participate()),
    ).toBeTruthy();
    expect(screen.queryByRole("button")).toBe(null);
  });
});
