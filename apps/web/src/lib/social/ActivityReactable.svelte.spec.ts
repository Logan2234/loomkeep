import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { layout } from "#lib/shell/layout.svelte.js";
import QueryHarness from "#lib/test/QueryHarness.svelte";
import { apiUrl, server } from "#lib/test/msw.js";
import { QueryClient } from "@tanstack/svelte-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import ActivityItem from "./ActivityItem.svelte";

function activity(
  reactions: Partial<ActivityEventDto["reactions"]> = {},
): ActivityEventDto {
  return {
    id: "e1",
    actor: { username: "julie", displayName: "Julie", avatarUrl: null },
    type: "FINISHED",
    domain: "MEDIA",
    level: "WORK",
    count: 1,
    targetType: "MEDIA",
    title: "Dune",
    href: "/app/media/movie/1",
    imageUrl: null,
    createdAt: "2026-12-01T12:00:00Z",
    data: {},
    reactions: {
      eventId: "e9",
      counts: [{ emote: "WOW", count: 1 }],
      mine: null,
      canReact: true,
      canReply: false,
      ...reactions,
    },
  };
}

function show(event: ActivityEventDto) {
  return render(QueryHarness, {
    props: {
      client: new QueryClient(),
      component: ActivityItem,
      props: { event },
    },
    target: document.body.appendChild(document.createElement("ul")),
  });
}

describe("activity reactions", () => {
  let calls: { method: string; body: unknown }[];

  beforeEach(() => {
    layout.compact = false;
    calls = [];
    server.use(
      http.post(apiUrl("/social/activity/e9/react"), async ({ request }) => {
        calls.push({ method: "POST", body: await request.json() });
        return new HttpResponse(null, { status: 201 });
      }),
      http.delete(apiUrl("/social/activity/e9/react"), () => {
        calls.push({ method: "DELETE", body: null });
        return new HttpResponse(null, { status: 200 });
      }),
      http.get(apiUrl("/social/activity/e9/reactors"), () =>
        HttpResponse.json([]),
      ),
    );
  });

  it("reacts from the hover bar on the event the reactions live on", async () => {
    show(activity());
    const bar = screen.getByRole("group", { name: m.common_react() });

    await userEvent.click(within(bar).getByRole("button", { name: "❤️" }));

    await waitFor(() =>
      expect(calls).toEqual([{ method: "POST", body: { emote: "LOVE" } }]),
    );
    const chips = screen.getByRole("group", {
      name: m.activity_reactors_title(),
    });
    expect(
      within(chips).getByRole("button", { name: /❤️/, pressed: true }),
    ).toBeTruthy();
  });

  it("lets go of the hover bar's focus once an emote is clicked, so the bar closes", async () => {
    show(activity());
    const bar = screen.getByRole("group", { name: m.common_react() });
    const love = within(bar).getByRole("button", { name: "❤️" });

    await userEvent.click(love);

    expect(document.activeElement).not.toBe(love);
  });

  it("keeps the focus on an emote pressed with the keyboard", async () => {
    show(activity());
    const bar = screen.getByRole("group", { name: m.common_react() });
    const love = within(bar).getByRole("button", { name: "❤️" });

    love.focus();
    await userEvent.keyboard("{Enter}");

    expect(document.activeElement).toBe(love);
  });

  it("lets go of the hover bar's focus once reply is clicked, so the bar closes", async () => {
    appConfig.chatEnabled = true;
    server.use(
      http.post(apiUrl("/chat/conversations"), () => new HttpResponse(null)),
    );
    show(activity({ canReply: true }));
    const bar = screen.getByRole("group", { name: m.common_react() });
    const reply = within(bar).getByRole("button", { name: m.common_reply() });

    await userEvent.click(reply);

    expect(document.activeElement).not.toBe(reply);
    appConfig.chatEnabled = false;
  });

  it("takes a reaction back when its chip is pressed again", async () => {
    show(
      activity({
        mine: "WOW",
        counts: [{ emote: "WOW", count: 2 }],
      }),
    );
    const chips = screen.getByRole("group", {
      name: m.activity_reactors_title(),
    });

    await userEvent.click(within(chips).getByRole("button", { name: /😮/ }));

    await waitFor(() =>
      expect(calls).toEqual([{ method: "DELETE", body: null }]),
    );
    expect(within(chips).getByRole("button", { name: /😮 1/ })).toBeTruthy();
  });

  it("opens the wheel on a long press, and closes it once an emote is picked", async () => {
    layout.compact = true;
    const { container } = show(activity());
    const card = container.querySelector("li")!;

    await fireEvent.pointerDown(card, {
      pointerType: "touch",
      clientX: 10,
      clientY: 10,
    });
    const wheel = await screen.findByRole(
      "group",
      { name: m.common_react() },
      { timeout: 1500 },
    );
    await fireEvent.pointerUp(card, { pointerType: "touch" });
    await userEvent.click(within(wheel).getByRole("button", { name: "❤️" }));

    await waitFor(() =>
      expect(calls).toEqual([{ method: "POST", body: { emote: "LOVE" } }]),
    );
    expect(screen.queryByRole("group", { name: m.common_react() })).toBeNull();
    expect(screen.queryByRole("button", { name: m.common_close() })).toBeNull();
  });

  it("lists who reacted to your own activity, each linked to their profile", async () => {
    server.use(
      http.get(apiUrl("/social/activity/e9/reactors"), () =>
        HttpResponse.json([
          {
            emote: "WOW",
            user: {
              id: "u1",
              username: "karim",
              displayName: "Karim",
              profileAccess: "PUBLIC",
              avatarUrl: null,
            },
          },
        ]),
      ),
    );
    show(activity({ canReact: false }));

    await userEvent.click(screen.getByRole("button", { name: /😮/ }));

    const link = await screen.findByRole("link", { name: /Karim/ });
    expect(link.getAttribute("href")).toBe("/app/u/karim");
  });

  it("shows your own activity's reactions without a bar to add one", () => {
    show(activity({ canReact: false }));

    expect(screen.queryByRole("group", { name: m.common_react() })).toBeNull();
    expect(
      screen.getByRole("group", { name: m.activity_reactors_title() }),
    ).toBeTruthy();
  });

  it("opens the wheel with no emote looking picked", async () => {
    layout.compact = true;
    const { container } = show(activity());
    const line = container.ownerDocument.querySelector("li")!;
    await fireEvent.pointerDown(line, {
      pointerType: "touch",
      isPrimary: true,
      button: 0,
    });
    const wheel = await screen.findByRole("group", { name: m.common_react() });

    expect(document.activeElement).toBe(wheel);
  });
});
