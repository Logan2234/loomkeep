import type { MemberDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import {
  memberAction,
  memberSearchText,
  mutualLine,
  patchMembers,
} from "./members";

const member = (extra: Partial<MemberDto> = {}): MemberDto => ({
  id: "julie",
  username: "julie",
  displayName: "Julie",
  profileAccess: "PUBLIC",
  avatarUrl: null,
  following: false,
  requested: false,
  isFriend: false,
  followsYou: false,
  followedYouAt: null,
  mutualCount: 0,
  mutualNames: [],
  ...extra,
});

describe("memberAction", () => {
  it("follows where the viewer stands with the member", () => {
    expect(memberAction(member({ isFriend: true, following: true }))).toBe(
      "profile",
    );
    expect(memberAction(member({ requested: true }))).toBe("pending");
    expect(memberAction(member({ following: true }))).toBe("following");
    expect(memberAction(member({ followsYou: true }))).toBe("followBack");
    expect(memberAction(member({ profileAccess: "PRIVATE" }))).toBe("request");
    expect(memberAction(member())).toBe("follow");
  });
});

describe("mutualLine", () => {
  it("names up to two mutual friends, then counts the rest", () => {
    expect(mutualLine(member())).toBeNull();
    expect(mutualLine(member({ mutualCount: 1, mutualNames: ["Max"] }))).toBe(
      m.members_mutual_one({ name: "Max" }),
    );
    expect(
      mutualLine(member({ mutualCount: 2, mutualNames: ["Léa", "Max"] })),
    ).toBe(m.members_mutual_two({ first: "Léa", second: "Max" }));
    expect(
      mutualLine(member({ mutualCount: 5, mutualNames: ["Léa", "Max"] })),
    ).toBe(m.members_mutual_more({ first: "Léa", second: "Max", count: 3 }));
  });
});

describe("memberSearchText", () => {
  it("drops the leading @ and waits for two characters", () => {
    expect(memberSearchText(" @jul ")).toBe("jul");
    expect(memberSearchText("@j")).toBeNull();
    expect(memberSearchText("")).toBeNull();
  });
});

describe("patchMembers", () => {
  it("swaps the member in a search and in both suggestion lists", () => {
    const followed = member({ following: true });

    expect(patchMembers([member()], followed)).toEqual([followed]);
    expect(
      patchMembers(
        { friendsOfFriends: [member()], followers: [member()] },
        followed,
      ),
    ).toEqual({ friendsOfFriends: [followed], followers: [followed] });
  });
});
