import type { MemberDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { ProfileAccess } from "@loomkeep/shared/enums";

export type MemberAction =
  "profile" | "pending" | "following" | "followBack" | "request" | "follow";

/** The one button a member row offers, from where the viewer stands. */
export function memberAction(member: MemberDto): MemberAction {
  if (member.isFriend) return "profile";
  if (member.requested) return "pending";
  if (member.following) return "following";
  if (member.followsYou) return "followBack";
  if (member.profileAccess === ProfileAccess.PRIVATE) return "request";
  return "follow";
}

const ACTION_LABELS: Record<MemberAction, () => string> = {
  profile: m.members_profile,
  pending: m.common_pending,
  following: m.profile_follow_following,
  followBack: m.profile_connections_follow_back,
  request: m.members_request,
  follow: m.common_follow,
};

// Taking back reads as such on hover; following reads as the call to act.
export const MEMBER_BUTTON_TONE: Record<MemberAction, string> = {
  follow: "btn-primary",
  followBack: "btn-primary",
  request: "btn-ghost",
  pending: "btn-ghost hover:border-danger hover:text-danger",
  following: "btn-ghost hover:border-danger hover:text-danger",
  profile: "btn-ghost",
};

export const memberActionLabel = (action: MemberAction): string =>
  ACTION_LABELS[action]();

/** Who the viewer and the member both count as friends, named up to two. */
export function mutualLine(member: MemberDto): string | null {
  const [first, second] = member.mutualNames;
  if (!first) return null;
  if (member.mutualCount === 1) return m.members_mutual_one({ name: first });

  if (member.mutualCount === 2 && second) {
    return m.members_mutual_two({ first, second });
  }

  return m.members_mutual_more({
    first,
    second: second ?? "",
    count: member.mutualCount - 2,
  });
}

/** Replaces the members a follow or an unfollow changed, in a search or the suggestions. */
export function patchMembers<T>(data: T, changed: MemberDto): T {
  const swap = (list: MemberDto[]) =>
    list.map((member) => (member.id === changed.id ? changed : member));
  if (Array.isArray(data)) return swap(data) as T;

  if (data && typeof data === "object" && "friendsOfFriends" in data) {
    const suggestions = data as unknown as {
      friendsOfFriends: MemberDto[];
      followers: MemberDto[];
    };
    return {
      ...suggestions,
      friendsOfFriends: swap(suggestions.friendsOfFriends),
      followers: swap(suggestions.followers),
    } as T;
  }

  return data;
}

const MIN_QUERY_LENGTH = 2;

/** What the member search sends: no leading "@", null until two characters. */
export function memberSearchText(query: string): string | null {
  const text = query.trim().replace(/^@/, "").trim();
  return text.length >= MIN_QUERY_LENGTH ? text : null;
}
