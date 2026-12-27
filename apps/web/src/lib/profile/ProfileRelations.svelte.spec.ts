import type { ConnectionDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProfileRelations from "./ProfileRelations.svelte";

const person = (username: string, displayName: string): ConnectionDto => ({
  id: username,
  username,
  displayName,
  profileAccess: "PUBLIC",
  avatarUrl: null,
  following: false,
  requested: false,
  isFriend: false,
});
const CAMILLE = person("camille", "Camille Roux");
const JULES = person("jules", "Jules Fabre");
const INES = { ...person("ines", "Inès Petit"), following: true };

beforeEach(() => {
  auth.user = { id: "me", username: "bob" } as UserDto;
  server.use(
    http.get(apiUrl("/social/users/bob/followers"), () =>
      HttpResponse.json([CAMILLE, JULES]),
    ),
    http.get(apiUrl("/social/users/bob/following"), () =>
      HttpResponse.json([CAMILLE, INES]),
    ),
    http.get(apiUrl("/social/feed"), () =>
      HttpResponse.json({
        items: [
          {
            type: "FINISHED",
            domain: "BOOKS",
            title: "Dune",
            data: {},
            count: 1,
            actor: { username: "camille" },
          },
        ],
        hasMore: false,
      }),
    ),
  );
});
afterEach(() => {
  auth.user = null;
});

function open(kind: "followers" | "following", manage = true) {
  renderWithQuery(ProfileRelations, {
    username: "bob",
    kind,
    manage,
    onClose: vi.fn(),
  });
}

const section = (name: string) =>
  within(screen.getByRole("region", { name: new RegExp(`^${name}`) }));

describe("ProfileRelations", () => {
  it("shows a friend once, first, with what they did last", async () => {
    open("followers");
    await screen.findByText(`${m.activity_finished()} Dune`);

    expect(section(m.common_friends()).getByText("Camille Roux")).toBeTruthy();
    expect(screen.getAllByText("Camille Roux")).toHaveLength(1);
    expect(
      section(m.profile_connections_followers_title()).getByText("Jules Fabre"),
    ).toBeTruthy();
    expect(
      section(m.profile_connections_following_title()).getByText("Inès Petit"),
    ).toBeTruthy();
  });

  it("puts the list that was asked for right after the friends", async () => {
    open("following");
    await screen.findByText("Inès Petit");

    expect(
      screen.getAllByRole("heading", { level: 4 }).map((h) => h.textContent),
    ).toEqual([
      expect.stringContaining(m.common_friends()),
      expect.stringContaining(m.profile_connections_following_title()),
      expect.stringContaining(m.profile_connections_followers_title()),
    ]);
  });

  it("finds a name across every list", async () => {
    open("followers");
    await userEvent.type(await screen.findByRole("searchbox"), "ines");

    expect(screen.getByText("Inès Petit")).toBeTruthy();
    expect(screen.queryByText("Camille Roux")).toBeNull();
  });

  it("offers nothing to change on someone else's profile", async () => {
    open("followers", false);
    await screen.findByText("Jules Fabre");

    expect(
      screen.queryByRole("button", {
        name: m.profile_connections_follow_back(),
      }),
    ).toBeNull();
  });

  it("follows a follower back", async () => {
    const followed = vi.fn();
    server.use(
      http.post(apiUrl("/social/users/:username/follow"), ({ params }) => {
        followed(params.username);
        return HttpResponse.json({
          isSelf: false,
          following: true,
          requested: false,
          followsYou: true,
          isFriend: true,
          blocking: false,
        });
      }),
    );
    open("followers");

    await userEvent.click(
      await screen.findByRole("button", {
        name: m.profile_connections_follow_back(),
      }),
    );

    await waitFor(() => expect(followed).toHaveBeenCalledWith("jules"));
  });

  it("removes a follower once the undo toast leaves", async () => {
    const removed = vi.fn();
    server.use(
      http.delete(apiUrl("/social/users/:username/follower"), ({ params }) => {
        removed(params.username);
        return HttpResponse.json({});
      }),
    );
    open("followers");

    await userEvent.click(
      await screen.findByRole("button", {
        name: m.profile_connections_remove({ name: "Jules Fabre" }),
      }),
    );
    await waitFor(() => expect(screen.queryByText("Jules Fabre")).toBeNull());
    expect(removed).not.toHaveBeenCalled();

    toast.dismiss(toast.items.at(-1)!.id);
    await waitFor(() => expect(removed).toHaveBeenCalledWith("jules"));
  });
});
