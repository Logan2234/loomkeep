import { addListItem } from "#lib/api/client.js";
import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { REVIEW_TARGET_LABEL } from "#lib/constants/review-targets.js";
import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ListPage from "./+page.svelte";

vi.mock("$app/state", () => ({
  page: {
    params: { id: "list" },
    url: new URL("http://localhost/app/lists/list"),
  },
}));
const goto = vi.hoisted(() => vi.fn());
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("#lib/realtime/socket.js", () => ({
  joinRealtimeRoom: () => () => {},
  onRealtimeEvent: () => () => {},
}));
beforeEach(() => {
  layout.compact = false;
});
afterEach(() => {
  layout.compact = true;
  for (const item of toast.items) toast.dismiss(item.id);
  auth.user = null;
});

const items = ["first", "second"].map((id) => ({
  id,
  targetType: "BOOK",
  targetId: id,
  position: 0,
  addedAt: "2026-10-01T00:00:00Z",
  note: null as string | null,
  target: { title: id, imageUrl: null, href: null },
}));
const list = {
  id: "list",
  title: "Reading",
  kind: "RANKED",
  visibility: "PRIVATE",
  collaborative: false,
  viewerRole: "OWNER",
  items,
  updatedAt: "2026-10-04T00:00:00Z",
  owner: {
    id: "owner",
    username: "owner",
    displayName: "Owner",
    avatarUrl: null,
  },
  members: [],
};

// Both interfaces share the page's logic, each with its own markup.
describe("list action failures", () => {
  it("keeps an item and shows an error when removal fails", async () => {
    server.use(
      http.get(apiUrl("/lists/me/list"), () => HttpResponse.json(list)),
      http.delete(apiUrl("/lists/list/items/first"), () =>
        HttpResponse.json({ code: ErrorCode.InternalError }, { status: 500 }),
      ),
    );
    renderWithQuery(ListPage, {});
    const user = userEvent.setup();
    const buttons = await screen.findAllByRole("button", {
      name: m.list_item_remove(),
    });
    await user.click(buttons[0]);
    toast.dismiss(toast.items.at(-1)!.id);
    await waitFor(() =>
      expect(toast.items.some((item) => item.variant === "error")).toBe(true),
    );
    expect(screen.getAllByText("first").length).toBeGreaterThan(0);
  });

  it.each([500, 409])(
    "reloads the list after a reorder returns %s",
    async (status) => {
      let reads = 0;
      server.use(
        http.get(apiUrl("/lists/me/list"), () => {
          reads++;
          return HttpResponse.json(list);
        }),
        http.put(apiUrl("/lists/list/items/order"), () =>
          HttpResponse.json({ code: ErrorCode.InternalError }, { status }),
        ),
      );
      renderWithQuery(ListPage, {});
      await screen.findAllByText("first");
      await fireEvent(
        screen.getByRole("list"),
        new CustomEvent("finalize", {
          detail: { items: [...items].reverse() },
        }),
      );
      await waitFor(() => expect(reads).toBe(2));
      expect(screen.getAllByRole("listitem")[0].textContent).toContain("first");
      if (status === 409)
        expect(screen.getByText(m.list_reorder_conflict())).toBeTruthy();
      else
        expect(toast.items.some((item) => item.variant === "error")).toBe(true);
    },
  );
});

describe("taking things off a list, with an undo", () => {
  it("hides a removed item at once and removes it once the toast leaves", async () => {
    const removed: string[] = [];
    server.use(
      http.get(apiUrl("/lists/me/list"), () => HttpResponse.json(list)),
      http.delete(apiUrl("/lists/list/items/:itemId"), ({ params }) => {
        removed.push(String(params.itemId));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithQuery(ListPage, {});
    const user = userEvent.setup();
    const [removeFirst] = await screen.findAllByRole("button", {
      name: m.list_item_remove(),
    });

    await user.click(removeFirst);
    await waitFor(() => expect(screen.queryAllByText("first")).toEqual([]));
    expect(toast.items.at(-1)?.message).toBe(m.list_item_removed_toast());
    expect(removed).toEqual([]);

    toast.dismiss(toast.items.at(-1)!.id);
    await waitFor(() => expect(removed).toEqual(["first"]));
  });

  it("removes an item before the same work is added again", async () => {
    const sent: string[] = [];
    server.use(
      http.get(apiUrl("/lists/me/list"), () => HttpResponse.json(list)),
      http.delete(apiUrl("/lists/list/items/:itemId"), async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        sent.push("delete");
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(apiUrl("/lists/list/items"), () => {
        sent.push("add");
        return HttpResponse.json(items[0]);
      }),
    );
    renderWithQuery(ListPage, {});
    const [removeFirst] = await screen.findAllByRole("button", {
      name: m.list_item_remove(),
    });
    await userEvent.setup().click(removeFirst);

    await addListItem("list", "BOOK", "first");

    expect(sent).toEqual(["delete", "add"]);
  });

  it("brings an item back on undo, without removing it", async () => {
    const removed: string[] = [];
    server.use(
      http.get(apiUrl("/lists/me/list"), () => HttpResponse.json(list)),
      http.delete(apiUrl("/lists/list/items/:itemId"), ({ params }) => {
        removed.push(String(params.itemId));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithQuery(ListPage, {});
    const user = userEvent.setup();
    const [removeFirst] = await screen.findAllByRole("button", {
      name: m.list_item_remove(),
    });

    await user.click(removeFirst);
    toast.selectAction(toast.items.at(-1)!.id);

    expect((await screen.findAllByText("first")).length).toBeGreaterThan(0);
    expect(removed).toEqual([]);
  });

  it("still names an item awaiting its removal in a reorder, last", async () => {
    let order: string[] = [];
    server.use(
      http.get(apiUrl("/lists/me/list"), () => HttpResponse.json(list)),
      http.put(apiUrl("/lists/list/items/order"), async ({ request }) => {
        order = ((await request.json()) as { orderedItemIds: string[] })
          .orderedItemIds;
        return HttpResponse.json(list);
      }),
    );
    renderWithQuery(ListPage, {});
    const user = userEvent.setup();
    const [removeFirst] = await screen.findAllByRole("button", {
      name: m.list_item_remove(),
    });
    await user.click(removeFirst);

    await fireEvent(
      screen.getByRole("list"),
      new CustomEvent("finalize", { detail: { items: [items[1]] } }),
    );

    await waitFor(() => expect(order).toEqual(["second", "first"]));
  });
});

describe("leaving a shared list", () => {
  it("goes back to the lists at once and leaves once the toast leaves", async () => {
    auth.user = { id: "me" } as UserDto;
    const left: string[] = [];
    server.use(
      http.get(apiUrl("/lists/me/list"), () =>
        HttpResponse.json({
          ...list,
          viewerRole: "EDITOR",
          author: list.owner,
        }),
      ),
      http.delete(apiUrl("/lists/list/members/:userId"), ({ params }) => {
        left.push(String(params.userId));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { unmount } = renderWithQuery(ListPage, {});
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(screen.getByRole("menuitem", { name: m.list_leave() }));
    expect(goto).toHaveBeenCalledWith("/app/lists");
    expect(toast.items.at(-1)?.message).toBe(m.list_left_toast());
    expect(left).toEqual([]);

    unmount();
    toast.dismiss(toast.items.at(-1)!.id);
    await waitFor(() => expect(left).toEqual(["me"]));
  });
});

describe("works of a domain the viewer turned off", () => {
  it("stay listed, with a warning instead of a link", async () => {
    auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
    server.use(
      http.get(apiUrl("/lists/me/list"), () =>
        HttpResponse.json({
          ...list,
          items: [
            {
              ...items[0],
              targetType: "MEDIA",
              target: { title: "Dune", imageUrl: null, href: "/app/media/1" },
            },
            {
              ...items[1],
              target: {
                title: "Neuromancer",
                imageUrl: null,
                href: "/app/books/2",
              },
            },
          ],
        }),
      ),
    );
    renderWithQuery(ListPage, {});
    await screen.findAllByText("Neuromancer");

    expect(
      screen.getByRole("link", { name: /Dune/ }).getAttribute("href"),
    ).toBe("/app/media/1");
    expect(screen.queryByRole("link", { name: /Neuromancer/ })).toBe(null);
    expect(
      screen.getByRole("img", {
        name: m.common_work_domain_off({ domain: m.common_Books() }),
      }),
    ).toBeTruthy();
  });
});

describe("a note on a list item", () => {
  it("shows the note under its title", async () => {
    server.use(
      http.get(apiUrl("/lists/me/list"), () =>
        HttpResponse.json({
          ...list,
          items: [{ ...items[0], note: "Pour Léa" }, items[1]],
        }),
      ),
    );
    renderWithQuery(ListPage, {});

    expect(await screen.findByText("Pour Léa")).toBeTruthy();
  });

  it("lets an editor write one, then shows it", async () => {
    let sent: unknown;
    server.use(
      http.get(apiUrl("/lists/me/list"), () => HttpResponse.json(list)),
      http.patch(apiUrl("/lists/list/items/first"), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ ...items[0], note: "Le meilleur" });
      }),
    );
    renderWithQuery(ListPage, {});
    const user = userEvent.setup();

    const [add] = await screen.findAllByRole("button", {
      name: m.list_item_note_add(),
    });
    await user.click(add);
    await user.type(
      screen.getByLabelText(m.list_item_note_label()),
      "  Le meilleur ",
    );
    await user.click(screen.getByRole("button", { name: m.common_save() }));

    expect(await screen.findByText("Le meilleur")).toBeTruthy();
    expect(sent).toEqual({ note: "Le meilleur" });
  });

  it("offers no note button to a viewer", async () => {
    server.use(
      http.get(apiUrl("/lists/me/list"), () =>
        HttpResponse.json({
          ...list,
          viewerRole: "VIEWER",
          author: list.owner,
        }),
      ),
    );
    renderWithQuery(ListPage, {});

    await screen.findAllByText("first");
    expect(
      screen.queryByRole("button", { name: m.list_item_note_add() }),
    ).toBeNull();
  });
});

describe("a list on a phone", () => {
  beforeEach(() => {
    layout.compact = true;
    server.use(
      http.get(apiUrl("/lists/me/list"), () => HttpResponse.json(list)),
    );
  });

  it("reads without edit tools, and a long press opens them", async () => {
    renderWithQuery(ListPage, {});

    const [title] = await screen.findAllByText("first");
    expect(
      screen.queryByRole("button", { name: m.list_item_remove() }),
    ).toBeNull();

    await fireEvent.pointerDown(title, { pointerType: "touch" });

    expect(
      await screen.findByRole("menuitem", { name: m.list_item_note_add() }),
    ).toBeTruthy();
    expect(
      screen.getByRole("menuitem", { name: m.list_item_arrange() }),
    ).toBeTruthy();
    expect(
      screen.getByRole("menuitem", { name: m.list_item_remove() }),
    ).toBeTruthy();
  });
});

describe("a list", () => {
  const serve = (over: object) =>
    server.use(
      http.get(apiUrl("/lists/me/list"), () =>
        HttpResponse.json({
          ...list,
          author: list.owner,
          description: null,
          ...over,
        }),
      ),
    );

  it("only lets a viewer look, and names its author", async () => {
    serve({ viewerRole: "VIEWER" });
    renderWithQuery(ListPage, {});

    expect(
      await screen.findByRole("heading", { name: "Reading" }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: /Owner/ })).toBeTruthy();
    for (const name of [
      m.common_add(),
      m.lists_edit(),
      m.list_item_remove(),
      m.list_item_note_add(),
    ])
      expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("says the domain of each work only when there are several", async () => {
    serve({});
    const { unmount } = renderWithQuery(ListPage, {});
    await screen.findAllByText("first");
    expect(screen.queryByText(REVIEW_TARGET_LABEL.BOOK)).toBeNull();
    unmount();

    serve({ items: [items[0], { ...items[1], targetType: "GAME" }] });
    renderWithQuery(ListPage, {});
    expect(await screen.findByText(REVIEW_TARGET_LABEL.GAME)).toBeTruthy();
    expect(screen.getByText(REVIEW_TARGET_LABEL.BOOK)).toBeTruthy();
  });
});
