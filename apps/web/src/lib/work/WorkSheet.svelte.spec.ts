import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { QueryClient } from "@tanstack/svelte-query";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RelatedCarousel from "./RelatedCarousel.svelte";
import WorkSheet from "./WorkSheet.svelte";

vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  fly: () => ({ duration: 0 }),
  scale: () => ({ duration: 0 }),
  slide: () => ({ duration: 0 }),
}));

const HADES: MessageWorkDto = {
  kind: "GAME",
  title: "Hades",
  imageUrl: null,
  href: "/app/games/113112",
  year: 2020,
  inLibrary: false,
};

let detail: Record<string, unknown>;
const added = vi.fn();
const membership = vi.fn();

beforeEach(() => {
  layout.compact = true;
  appConfig.chatEnabled = true;
  added.mockClear();
  membership.mockClear();
  detail = {
    source: "IGDB",
    sourceId: "113112",
    title: "Hades",
    year: 2020,
    coverUrl: null,
    developers: [],
    commentTargetId: null,
    entry: null,
  };
  server.use(
    http.get(apiUrl("/games/igdb/113112"), () => HttpResponse.json(detail)),
    http.put(apiUrl("/games"), async ({ request }) => {
      added(await request.json());
      return HttpResponse.json({ id: "entry-1", game: { id: "game-1" } });
    }),
    http.get(apiUrl("/lists/editable"), () => HttpResponse.json([])),
    http.get(apiUrl("/lists/me/membership"), ({ request }) => {
      membership(new URL(request.url).searchParams.get("targetId"));
      return HttpResponse.json({});
    }),
    http.get(apiUrl("/chat/friends"), () => HttpResponse.json([])),
    http.get(apiUrl("/chat/conversations"), () =>
      HttpResponse.json({ items: [], hasMore: false }),
    ),
  );
});

const action = (name: string) => screen.queryByRole("menuitem", { name });

describe("WorkSheet", () => {
  it("adds the work where its domain starts it, then closes", async () => {
    const onclose = vi.fn();
    renderWithQuery(WorkSheet, { work: HADES, onclose });

    const add = action(m.library_add()) as HTMLButtonElement;
    // Until the library has answered, adding could reset a finished work.
    expect(add.disabled).toBe(true);
    await waitFor(() => expect(add.disabled).toBe(false));
    await userEvent.click(add);

    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(added).toHaveBeenCalledExactlyOnceWith({
      source: "IGDB",
      sourceId: "113112",
      status: "BACKLOG",
    });
  });

  it("says where a followed work stands instead of adding it again", async () => {
    detail.entry = { id: "e1", status: "COMPLETED", game: { id: "game-1" } };
    renderWithQuery(WorkSheet, { work: HADES, onclose: vi.fn() });

    await screen.findByText(m.library_status_completed());
    expect(action(m.library_add())).toBeNull();
    expect(action(m.add_to_list_button())).toBeTruthy();
    expect(action(m.common_share())).toBeTruthy();
  });

  it("opens the lists on a work stored without being tracked", async () => {
    detail.commentTargetId = "game-1";
    renderWithQuery(WorkSheet, { work: HADES, onclose: vi.fn() });

    await userEvent.click(action(m.add_to_list_button())!);

    await screen.findByRole("dialog", { name: m.add_to_list_button() });
    await waitFor(() => expect(membership).toHaveBeenCalledWith("game-1"));
  });

  it("knows, opened again, the list the work was just put in", async () => {
    server.use(
      http.get(apiUrl("/lists/editable"), () =>
        HttpResponse.json([
          {
            id: "sf",
            title: "Top SF",
            role: "OWNER",
            visibility: "PRIVATE",
            itemCount: 0,
            previewImageUrls: [],
          },
        ]),
      ),
      http.post(apiUrl("/lists/sf/works"), () => {
        detail = { ...detail, commentTargetId: "game-1" };
        return HttpResponse.json(
          { id: "item", targetId: "game-1" },
          { status: 201 },
        );
      }),
      http.get(apiUrl("/lists/me/membership"), () =>
        HttpResponse.json({ sf: "item" }),
      ),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    });
    const props = { work: HADES, onclose: vi.fn() };
    const list = () => screen.findByRole("checkbox", { name: "Top SF" });
    const ticked = async () => (await list()).getAttribute("aria-checked");

    const first = renderWithQuery(WorkSheet, props, client);
    await waitFor(() =>
      expect((action(m.library_add()) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    await userEvent.click(action(m.add_to_list_button())!);
    await userEvent.click(await list());
    await waitFor(async () => expect(await ticked()).toBe("true"));
    first.unmount();

    renderWithQuery(WorkSheet, props, client);
    await userEvent.click(action(m.add_to_list_button())!);
    await waitFor(async () => expect(await ticked()).toBe("true"));
  });

  it("never offers to send an 18+ title to a friend", async () => {
    renderWithQuery(WorkSheet, { work: HADES, adult: true, onclose: vi.fn() });

    await userEvent.click(action(m.common_share())!);

    await screen.findByRole("dialog", {
      name: m.share_work_title({ title: "Hades" }),
    });
    expect(screen.queryByText(m.share_work_send_to())).toBeNull();
  });
});

describe("RelatedCarousel", () => {
  const props = {
    title: "Similar",
    items: [
      {
        key: "113112",
        href: HADES.href,
        cover: null,
        title: "Hades",
        kind: "GAME" as const,
        year: 2020,
        adult: false,
      },
    ],
  };
  const hold = () =>
    fireEvent.pointerDown(screen.getByRole("link", { name: /Hades/ }), {
      pointerType: "touch",
    });

  it("opens the sheet on a long press on a phone", async () => {
    renderWithQuery(RelatedCarousel, props);
    await hold();
    expect(await screen.findByRole("menu")).toBeTruthy();
  });

  it("leaves a long press alone on a wide screen", async () => {
    layout.compact = false;
    renderWithQuery(RelatedCarousel, props);
    await hold();
    await new Promise((done) => setTimeout(done, 600));
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
