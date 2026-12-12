import type {
  UpdateVisibilitySettingsBody,
  UserSummaryDto,
} from "#lib/api/generated/contracts.js";
import type {
  ListItemTargetType,
  PagedResult,
} from "@loomkeep/shared/contracts";
import type {
  ProfilePreviewAudience,
  ReportCategory,
  ReportMotif,
  ReportProfilePart,
} from "@loomkeep/shared/enums";
import { request } from "./core";
import { typedRequest } from "./generated/typed-request";

/** Your own sign-up link, minted on first ask (SOC-02). */
export const getPersonalInvitation = () => typedRequest("/users/me/invitation");

export const renewPersonalInvitation = () =>
  typedRequest("/users/me/invitation/renew", { method: "POST" });

export const getProfile = (
  username: string,
  profilePreview?: ProfilePreviewAudience,
) =>
  typedRequest("/social/users/{username}", {
    params: { username },
    profilePreview,
  });

/**
 * Your own profile, served by the users module rather than the social one:
 * everything under /social is behind SocialFeatureGuard, so on a
 * SOCIAL_ENABLED=false instance `getProfile` 404s and the profile page —
 * level, XP, streak, per-domain counts, none of it social — had nothing to
 * render. Same payload either way.
 */
export const getMyProfile = () =>
  typedRequest("/users/me/profile", {
    method: "GET",
  });

export const followUser = (username: string) =>
  typedRequest("/social/users/{username}/follow", {
    method: "POST",
    params: { username },
  });

export const unfollowUser = (username: string) =>
  typedRequest("/social/users/{username}/follow", {
    method: "DELETE",
    params: { username },
  });

export const removeFollower = (username: string) =>
  typedRequest("/social/users/{username}/follower", {
    method: "DELETE",
    params: { username },
  });

export const blockUser = (username: string) =>
  typedRequest("/social/users/{username}/block", {
    method: "POST",
    params: { username },
  });

export const unblockUser = (username: string) =>
  typedRequest("/social/users/{username}/block", {
    method: "DELETE",
    params: { username },
  });

export const reportUser = (
  username: string,
  report: {
    profilePart: ReportProfilePart;
    category: ReportCategory;
    motif?: ReportMotif;
    reason?: string;
  },
): Promise<void> =>
  typedRequest("/social/users/{username}/report", {
    method: "POST",
    params: { username },
    body: report,
  });

/** Members by display name or username (SOC-01); empty under two characters. */
export const searchMembers = (q: string) =>
  typedRequest("/social/members", { query: { q } });

export const getMemberSuggestions = () =>
  typedRequest("/social/members/suggestions");

export const getFollowRequests = () => typedRequest("/social/requests");

export const getBlockedUsers = (page: number) =>
  request<PagedResult<UserSummaryDto>>(`/social/blocked?page=${page}`);

export const acceptFollowRequest = (id: string): Promise<void> =>
  typedRequest("/social/requests/{id}/accept", {
    method: "POST",
    params: { id },
  });

export const rejectFollowRequest = (id: string): Promise<void> =>
  typedRequest("/social/requests/{id}/reject", {
    method: "POST",
    params: { id },
  });

export const getUserFollowers = (
  username: string,
  profilePreview?: ProfilePreviewAudience,
) =>
  typedRequest("/social/users/{username}/followers", {
    params: { username },
    profilePreview,
  });

export const getUserFollowing = (
  username: string,
  profilePreview?: ProfilePreviewAudience,
) =>
  typedRequest("/social/users/{username}/following", {
    params: { username },
    profilePreview,
  });

export const getPrivacySettings = () => typedRequest("/social/me/privacy");

export const updatePrivacySettings = (body: UpdateVisibilitySettingsBody) =>
  typedRequest("/social/me/privacy", { method: "PATCH", body });

export const getGhostSwitchImpact = () =>
  typedRequest("/social/me/privacy/ghost-impact");

/** The friends who track a work, where their library visibility allows. */
export const getWorkFriends = (targetType: ListItemTargetType, id: string) =>
  typedRequest("/social/works/{type}/{id}/friends", {
    params: { type: targetType, id },
  });
