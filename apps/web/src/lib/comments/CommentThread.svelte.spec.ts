import type { CommentDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { fireEvent, screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import CommentThread from "./CommentThread.svelte";

vi.mock("#lib/realtime/socket.js", () => ({
  onRealtimeEvent: () => () => {},
}));
vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  fly: () => ({ duration: 0 }),
  scale: () => ({ duration: 0 }),
  slide: () => ({ duration: 0 }),
}));

const comment = (id: string, authorId: string): CommentDto => ({
  id,
  targetType: "MEDIA",
  targetId: "m1",
  parentId: null,
  text: `Commentaire ${id}`,
  deleted: false,
  deletedByAdmin: false,
  edited: false,
  spoilerTag: false,
  masked: false,
  createdAt: "2026-10-09T20:00:00.000Z",
  updatedAt: "2026-10-09T20:00:00.000Z",
  author: {
    id: authorId,
    username: authorId,
    displayName: authorId.toUpperCase(),
    avatarUrl: null,
    profileAccess: "PUBLIC",
  },
  mentions: [],
  reactions: [],
  myReaction: null,
  replies: [],
  replyCount: 0,
});

afterEach(() => {
  auth.user = null;
  applyUiVersion(false);
});

describe("CommentThread", () => {
  // The same menu as a message in Messages: what's offered depends on whose
  // comment it is.
  it("offers each comment's actions in its menu", async () => {
    auth.user = { id: "me" } as UserDto;
    server.use(
      http.get(apiUrl("/comments/MEDIA/m1"), () =>
        HttpResponse.json({
          items: [comment("c1", "lea"), comment("c2", "me")],
          hasMore: false,
        }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(CommentThread, {
      targetType: "MEDIA",
      targetId: "m1",
      canParticipate: true,
    });

    await screen.findByText("Commentaire c1");
    const [theirs, mine] = screen.getAllByRole("button", {
      name: m.common_more_actions(),
    });

    await user.click(theirs);
    const items = () =>
      screen.getAllByRole("menuitem").map((item) => item.textContent?.trim());
    expect(items()).toEqual([
      m.common_reply(),
      m.chat_copy_text(),
      m.common_report(),
    ]);

    await user.keyboard("{Escape}");
    await user.click(mine);
    expect(items()).toEqual([
      m.common_reply(),
      m.common_edit(),
      m.chat_copy_text(),
      m.common_delete(),
    ]);
  });

  it("keeps replying in sight in the V2, on a comment but not on a reply", async () => {
    applyUiVersion(true);
    auth.user = { id: "me" } as UserDto;
    const parent = comment("c1", "lea");
    server.use(
      http.get(apiUrl("/comments/MEDIA/m1"), () =>
        HttpResponse.json({
          items: [
            {
              ...parent,
              replies: [{ ...comment("c2", "tom"), parentId: "c1" }],
              replyCount: 1,
            },
          ],
          hasMore: false,
        }),
      ),
    );
    renderWithQuery(CommentThread, {
      targetType: "MEDIA",
      targetId: "m1",
      canParticipate: true,
    });

    await screen.findByText("Commentaire c2");
    expect(
      screen.getAllByRole("button", { name: m.common_react() }),
    ).toHaveLength(2);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: m.common_reply() }));
    expect(
      await screen.findByRole("textbox", { name: m.comment_reply_label() }),
    ).toBeTruthy();
  });

  // The sheet closes as the action runs: the comment it was opened on must
  // still be the one acted on.
  describe("the long-press sheet", () => {
    async function openSheet() {
      auth.user = { id: "me" } as UserDto;
      const reactions: unknown[] = [];
      server.use(
        http.get(apiUrl("/comments/MEDIA/m1"), () =>
          HttpResponse.json({ items: [comment("c1", "me")], hasMore: false }),
        ),
        http.all(apiUrl("/comments/c1/react"), async ({ request }) => {
          reactions.push(await request.json());
          return new HttpResponse(null, { status: 204 });
        }),
      );
      renderWithQuery(CommentThread, {
        targetType: "MEDIA",
        targetId: "m1",
        canParticipate: true,
      });
      await fireEvent.pointerDown(await screen.findByText("Commentaire c1"), {
        pointerType: "touch",
      });
      const sheet = await screen.findByRole("menu");
      // The press's own click, which the long press swallows.
      await fireEvent.click(sheet);
      return { user: userEvent.setup(), reactions };
    }

    it("edits the comment pressed", async () => {
      const { user } = await openSheet();

      await user.click(screen.getByRole("menuitem", { name: m.common_edit() }));

      expect(
        await screen.findByRole("textbox", { name: m.common_edit() }),
      ).toBeTruthy();
    });

    it("reacts to the comment pressed", async () => {
      const { user, reactions } = await openSheet();

      const picker = screen.getAllByRole("group", { name: m.common_react() });
      await user.click(within(picker.at(-1)!).getAllByRole("button")[0]);

      await waitFor(() => expect(reactions).toHaveLength(1));
    });
  });

  it("drops a deleted comment at once and deletes it once the undo toast leaves", async () => {
    auth.user = { id: "me" } as UserDto;
    const deleted: string[] = [];
    server.use(
      http.get(apiUrl("/comments/MEDIA/m1"), () =>
        HttpResponse.json({ items: [comment("c2", "me")], hasMore: false }),
      ),
      http.delete(apiUrl("/comments/:id"), ({ params }) => {
        deleted.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(CommentThread, {
      targetType: "MEDIA",
      targetId: "m1",
      canParticipate: true,
    });
    await screen.findByText("Commentaire c2");

    await user.click(
      screen.getByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(screen.getByRole("menuitem", { name: m.common_delete() }));

    await waitFor(() =>
      expect(screen.queryByText("Commentaire c2")).toBeNull(),
    );
    expect(deleted).toEqual([]);

    toast.selectAction(toast.items.at(-1)!.id);
    expect(await screen.findByText("Commentaire c2")).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(screen.getByRole("menuitem", { name: m.common_delete() }));
    toast.dismiss(toast.items.at(-1)!.id);

    await waitFor(() => expect(deleted).toEqual(["c2"]));
  });

  it("draws the new line above what others wrote since the last read", async () => {
    auth.user = { id: "me" } as UserDto;
    server.use(
      http.get(apiUrl("/comments/MEDIA/m1"), () =>
        HttpResponse.json({
          items: [
            { ...comment("c2", "lea"), createdAt: "2026-10-09T22:00:00.000Z" },
            comment("c1", "malo"),
          ],
          hasMore: false,
        }),
      ),
    );
    renderWithQuery(CommentThread, {
      targetType: "MEDIA",
      targetId: "m1",
      canParticipate: true,
      unreadAfter: "2026-10-09T21:00:00.000Z",
    });

    const line = await screen.findByRole("separator", {
      name: m.chat_unread_from_here(),
    });
    expect(
      line.compareDocumentPosition(screen.getByText("Commentaire c2")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      line.compareDocumentPosition(screen.getByText("Commentaire c1")) &
        Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });
});
