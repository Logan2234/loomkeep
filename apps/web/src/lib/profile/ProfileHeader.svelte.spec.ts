import type {
  RelationshipDto,
  SocialProfileDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ProfileHeader from "./ProfileHeader.svelte";

vi.mock("svelte/transition", () => ({
  fade: () => ({ duration: 0 }),
  fly: () => ({ duration: 0 }),
  scale: () => ({ duration: 0 }),
}));

const PROFILE = {
  username: "lea",
  displayName: "Léa",
  profileAccess: "PUBLIC",
  avatarUrl: null,
  bio: null,
  followerCount: 3,
  followingCount: 4,
  reviewsCount: 2,
  listsCount: 1,
  commentsCount: 9,
} as unknown as SocialProfileDto;

function renderHeader(
  rel: Partial<RelationshipDto>,
  onUnfriend = vi.fn(),
  selfManage = false,
  profile = PROFILE,
) {
  renderWithQuery(ProfileHeader, {
    profile,
    rel: {
      isSelf: false,
      following: true,
      requested: false,
      followsYou: false,
      isFriend: false,
      blocking: false,
      ...rel,
    },
    selfManage,
    busy: false,
    followLabel: rel.following
      ? m.profile_follow_following()
      : m.common_follow(),
    onToggleFollow: vi.fn(),
    onUnfriend,
    onToggleBlock: vi.fn(),
    onReport: vi.fn(),
    onOpenAvatarZoom: vi.fn(),
    onOpenAvatarModal: vi.fn(),
    onOpenEditProfile: vi.fn(),
    onOpenShareModal: vi.fn(),
    onOpenConnections: vi.fn(),
  });
  return onUnfriend;
}

describe("ProfileHeader", () => {
  it("offers to follow someone not followed yet", () => {
    renderHeader({ following: false, followsYou: true });

    expect(
      screen.getByRole("button", { name: m.common_follow() }),
    ).toBeTruthy();
  });

  // An admin sees a Figurant's profile in full, but the API refuses any
  // follow towards one.
  it("offers no follow on a Figurant's profile, even to an admin", () => {
    auth.user = { id: "admin", role: "ADMIN" } as UserDto;
    renderHeader({ following: false }, vi.fn(), false, {
      ...PROFILE,
      profileAccess: "GHOST",
    });

    expect(
      screen.queryByRole("button", { name: m.common_follow() }),
    ).toBeNull();
    auth.user = null;
  });

  it("lets a Figurant follow public profiles only", () => {
    auth.user = { id: "ghost", profileAccess: "GHOST" } as UserDto;
    renderHeader({ following: false }, vi.fn(), false, {
      ...PROFILE,
      profileAccess: "PRIVATE",
    });

    expect(
      screen.queryByRole("button", { name: m.common_follow() }),
    ).toBeNull();
    auth.user = null;
  });

  it("lets an admin write to someone who isn't a friend", () => {
    appConfig.chatEnabled = true;
    auth.user = { id: "admin", role: "ADMIN" } as UserDto;
    renderHeader({ following: false, followsYou: false });

    expect(
      screen.getByRole("button", { name: m.profile_message() }),
    ).toBeTruthy();
    auth.user = null;
    appConfig.chatEnabled = false;
  });

  it("offers no message to a regular user who isn't a friend", () => {
    appConfig.chatEnabled = true;
    renderHeader({ following: false, followsYou: false });

    expect(
      screen.queryByRole("button", { name: m.profile_message() }),
    ).toBeNull();
    appConfig.chatEnabled = false;
  });

  it("puts unfollowing in the menu once followed", async () => {
    const user = userEvent.setup();
    renderHeader({ following: true, followsYou: false });

    expect(
      screen.queryByRole("button", { name: m.profile_follow_following() }),
    ).toBe(null);
    await user.click(
      screen.getByRole("button", { name: m.common_more_actions() }),
    );
    expect(
      screen.getByRole("menuitem", { name: m.common_unfollow() }),
    ).toBeTruthy();
  });

  // Ending a friendship is rarer than following: it moves to the menu.
  it("puts unfollowing a friend in the menu instead", async () => {
    const user = userEvent.setup();
    const onUnfriend = renderHeader({ following: true, followsYou: true });

    expect(
      screen.queryByRole("button", { name: m.profile_follow_following() }),
    ).toBe(null);

    await user.click(
      screen.getByRole("button", { name: m.common_more_actions() }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: m.profile_unfriend() }),
    );

    expect(onUnfriend).toHaveBeenCalled();
  });

  it("names its own actions and counts on one line, without comments", () => {
    renderHeader({ isSelf: true }, vi.fn(), true);

    expect(screen.getByRole("button", { name: m.common_edit() })).toBeTruthy();
    expect(screen.getByRole("button", { name: m.common_share() })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: m.common_settings() }),
    ).toBeTruthy();
    expect(screen.queryByText("9")).toBe(null);
  });
});
