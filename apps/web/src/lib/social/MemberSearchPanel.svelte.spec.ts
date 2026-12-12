import type { MemberDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import MemberSearchPanel from "./MemberSearchPanel.svelte";

const member = (extra: Partial<MemberDto> = {}): MemberDto => ({
  id: "julie",
  username: "julie",
  displayName: "Julie Marchand",
  profileAccess: "PUBLIC",
  avatarUrl: null,
  following: false,
  requested: false,
  isFriend: false,
  followsYou: false,
  followedYouAt: null,
  mutualCount: 2,
  mutualNames: ["Léa", "Max"],
  ...extra,
});

describe("MemberSearchPanel", () => {
  beforeEach(() => {
    appConfig.registrationEnabled = true;
  });
  afterEach(() => {
    appConfig.registrationEnabled = false;
  });

  it("suggests friends of friends before anything is typed", async () => {
    server.use(
      http.get(apiUrl("/social/members/suggestions"), () =>
        HttpResponse.json({
          friendsOfFriends: [member()],
          followers: [
            member({
              id: "karim",
              username: "karim",
              displayName: "Karim",
              followsYou: true,
              followedYouAt: "2026-03-04T00:00:00Z",
              mutualCount: 0,
              mutualNames: [],
            }),
          ],
        }),
      ),
    );

    renderWithQuery(MemberSearchPanel, { query: "" });

    expect(
      await screen.findByRole("heading", {
        name: m.members_friends_of_friends(),
      }),
    ).toBeTruthy();
    expect(screen.getByText(/Julie Marchand/)).toBeTruthy();
    expect(
      screen.getByText(
        new RegExp(m.members_mutual_two({ first: "Léa", second: "Max" })),
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: m.profile_connections_follow_back() }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: m.chat_invite_title() }),
    ).toBeTruthy();
  });

  it("searches as you type and follows from the row, which stays", async () => {
    let followed = "";
    server.use(
      http.get(apiUrl("/social/members"), ({ request }) =>
        HttpResponse.json(
          new URL(request.url).searchParams.get("q") === "jul"
            ? [
                member(),
                member({
                  id: "jules",
                  username: "jules",
                  displayName: "Jules",
                  profileAccess: "PRIVATE",
                  mutualCount: 0,
                  mutualNames: [],
                }),
              ]
            : [],
        ),
      ),
      http.post(apiUrl("/social/users/:username/follow"), ({ params }) => {
        followed = String(params.username);
        return HttpResponse.json({
          isSelf: false,
          following: true,
          requested: false,
          followsYou: false,
          isFriend: false,
          blocking: false,
        });
      }),
    );

    renderWithQuery(MemberSearchPanel, { query: "@jul" });

    const follow = await screen.findByRole("button", {
      name: m.common_follow(),
    });
    expect(
      screen.getByRole("button", { name: m.members_request() }),
    ).toBeTruthy();
    await userEvent.click(follow);

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: m.profile_follow_following() }),
      ).toBeTruthy(),
    );
    expect(followed).toBe("julie");
  });

  it("offers the shortcuts when no member matches", async () => {
    server.use(
      http.get(apiUrl("/social/members"), () => HttpResponse.json([])),
    );

    renderWithQuery(MemberSearchPanel, { query: "zzq" });

    expect(await screen.findByText(m.members_no_match())).toBeTruthy();
    expect(
      screen.getByRole("button", { name: m.members_my_qr() }),
    ).toBeTruthy();
  });
});
