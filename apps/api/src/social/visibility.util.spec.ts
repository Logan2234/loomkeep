import { ProfileAccess, VisibilityAudience } from "@loomkeep/shared/enums";
import {
  computeIsFriend,
  resolveFacet,
  resolveOwnVisibility,
  resolveProfileVisibility,
  resolveReviewVisibility,
  type ViewerRelation,
} from "./visibility.util";

function relation(over: Partial<ViewerRelation> = {}): ViewerRelation {
  return {
    isSelf: false,
    following: false,
    requested: false,
    followsYou: false,
    isFriend: false,
    blocking: false,
    blockedByTarget: false,
    isAdmin: false,
    ...over,
  };
}

describe("computeIsFriend", () => {
  it("PUBLIC target requires a mutual accepted follow", () => {
    expect(computeIsFriend(ProfileAccess.PUBLIC, true, true)).toBe(true);
    expect(computeIsFriend(ProfileAccess.PUBLIC, true, false)).toBe(false);
    expect(computeIsFriend(ProfileAccess.PUBLIC, false, true)).toBe(false);
  });

  it("PRIVATE target treats an accepted follow (approved) as friend-level", () => {
    expect(computeIsFriend(ProfileAccess.PRIVATE, true, false)).toBe(true);
    expect(computeIsFriend(ProfileAccess.PRIVATE, false, false)).toBe(false);
  });

  it("GHOST is never a friend", () => {
    expect(computeIsFriend(ProfileAccess.GHOST, true, true)).toBe(false);
  });
});

describe("resolveProfileVisibility", () => {
  it("self and PUBLIC are full", () => {
    expect(
      resolveProfileVisibility(
        ProfileAccess.PRIVATE,
        relation({ isSelf: true }),
      ),
    ).toBe("full");
    expect(resolveProfileVisibility(ProfileAccess.PUBLIC, relation())).toBe(
      "full",
    );
  });

  it("PRIVATE stranger is locked, approved follower is full", () => {
    expect(resolveProfileVisibility(ProfileAccess.PRIVATE, relation())).toBe(
      "locked",
    );
    expect(
      resolveProfileVisibility(
        ProfileAccess.PRIVATE,
        relation({ following: true }),
      ),
    ).toBe("full");
  });

  it("GHOST and blocks are hidden (never locked)", () => {
    expect(resolveProfileVisibility(ProfileAccess.GHOST, relation())).toBe(
      "hidden",
    );
    expect(
      resolveProfileVisibility(
        ProfileAccess.PRIVATE,
        relation({ blockedByTarget: true }),
      ),
    ).toBe("hidden");
    expect(
      resolveProfileVisibility(
        ProfileAccess.PUBLIC,
        relation({ blocking: true }),
      ),
    ).toBe("hidden");
  });
});

describe("resolveFacet", () => {
  it("self sees everything, blocked sees nothing", () => {
    expect(
      resolveFacet(
        ProfileAccess.PRIVATE,
        VisibilityAudience.NONE,
        relation({ isSelf: true }),
      ),
    ).toBe(true);
    expect(
      resolveFacet(
        ProfileAccess.PUBLIC,
        VisibilityAudience.PUBLIC,
        relation({ blocking: true }),
      ),
    ).toBe(false);
  });

  it("NONE hides, FRIENDS needs friendship", () => {
    expect(
      resolveFacet(
        ProfileAccess.PUBLIC,
        VisibilityAudience.NONE,
        relation({ isFriend: true }),
      ),
    ).toBe(false);
    expect(
      resolveFacet(
        ProfileAccess.PUBLIC,
        VisibilityAudience.FRIENDS,
        relation({ isFriend: true }),
      ),
    ).toBe(true);
    expect(
      resolveFacet(
        ProfileAccess.PUBLIC,
        VisibilityAudience.FRIENDS,
        relation(),
      ),
    ).toBe(false);
  });

  it("PUBLIC setting is visible to any viewer on a PUBLIC profile", () => {
    expect(
      resolveFacet(ProfileAccess.PUBLIC, VisibilityAudience.PUBLIC, relation()),
    ).toBe(true);
  });

  it("a PRIVATE profile caps a PUBLIC setting down to FRIENDS", () => {
    // Non-friend viewer: capped PUBLIC→FRIENDS means hidden.
    expect(
      resolveFacet(
        ProfileAccess.PRIVATE,
        VisibilityAudience.PUBLIC,
        relation(),
      ),
    ).toBe(false);
    // Friend viewer: allowed.
    expect(
      resolveFacet(
        ProfileAccess.PRIVATE,
        VisibilityAudience.PUBLIC,
        relation({ isFriend: true }),
      ),
    ).toBe(true);
  });

  it("GHOST hides every facet", () => {
    expect(
      resolveFacet(
        ProfileAccess.GHOST,
        VisibilityAudience.PUBLIC,
        relation({ isFriend: true }),
      ),
    ).toBe(false);
  });
});

describe("resolveReviewVisibility", () => {
  it("is always visible to the author themself", () => {
    expect(
      resolveReviewVisibility(
        "FRIENDS",
        ProfileAccess.PRIVATE,
        relation({ isSelf: true }),
      ),
    ).toBe(true);
  });

  it("is hidden across a block, either direction", () => {
    expect(
      resolveReviewVisibility(
        "PUBLIC",
        ProfileAccess.PUBLIC,
        relation({ blocking: true }),
      ),
    ).toBe(false);
    expect(
      resolveReviewVisibility(
        "PUBLIC",
        ProfileAccess.PUBLIC,
        relation({ blockedByTarget: true }),
      ),
    ).toBe(false);
  });

  // The one deliberate divergence from resolveOwnVisibility: a Figurant's
  // review stays reachable (shown under their pseudonym) instead of hidden.
  it("stays visible for a Figurant author, unlike resolveOwnVisibility", () => {
    expect(
      resolveReviewVisibility("FRIENDS", ProfileAccess.GHOST, relation()),
    ).toBe(true);
  });

  it("a PUBLIC review only reaches a PUBLIC author's audience", () => {
    expect(
      resolveReviewVisibility("PUBLIC", ProfileAccess.PUBLIC, relation()),
    ).toBe(true);
    expect(
      resolveReviewVisibility("PUBLIC", ProfileAccess.PRIVATE, relation()),
    ).toBe(false);
  });

  // A private profile caps PUBLIC to FRIENDS: it narrows the audience, it
  // never hides the review from the friends a FRIENDS review would reach.
  it("a PUBLIC review on a PRIVATE profile still reaches its friends", () => {
    expect(
      resolveReviewVisibility(
        "PUBLIC",
        ProfileAccess.PRIVATE,
        relation({ following: true }),
      ),
    ).toBe(true);
  });

  it("a FRIENDS review needs isFriend (via computeIsFriend)", () => {
    // PRIVATE author: following them is enough.
    expect(
      resolveReviewVisibility(
        "FRIENDS",
        ProfileAccess.PRIVATE,
        relation({ following: true }),
      ),
    ).toBe(true);
    expect(
      resolveReviewVisibility("FRIENDS", ProfileAccess.PRIVATE, relation()),
    ).toBe(false);
    // PUBLIC author: needs a *mutual* follow.
    expect(
      resolveReviewVisibility(
        "FRIENDS",
        ProfileAccess.PUBLIC,
        relation({ following: true }),
      ),
    ).toBe(false);
    expect(
      resolveReviewVisibility(
        "FRIENDS",
        ProfileAccess.PUBLIC,
        relation({ following: true, followsYou: true }),
      ),
    ).toBe(true);
  });
});

describe("resolveOwnVisibility", () => {
  it("caps PUBLIC to FRIENDS on a PRIVATE profile", () => {
    expect(
      resolveOwnVisibility("PUBLIC", ProfileAccess.PRIVATE, relation()),
    ).toBe(false);
    expect(
      resolveOwnVisibility(
        "PUBLIC",
        ProfileAccess.PRIVATE,
        relation({ following: true }),
      ),
    ).toBe(true);
  });
});

describe("an admin viewer", () => {
  const admin = relation({ isAdmin: true, blocking: true });

  it("opens any profile in full, Figurant and block included", () => {
    expect(resolveProfileVisibility(ProfileAccess.PRIVATE, admin)).toBe("full");
    expect(resolveProfileVisibility(ProfileAccess.GHOST, admin)).toBe("full");
  });

  it("sees every facet whatever its audience", () => {
    for (const setting of Object.values(VisibilityAudience)) {
      expect(resolveFacet(ProfileAccess.PRIVATE, setting, admin)).toBe(true);
      expect(resolveFacet(ProfileAccess.GHOST, setting, admin)).toBe(true);
    }
  });

  it("sees reviews and lists set to PRIVATE", () => {
    expect(resolveOwnVisibility("PRIVATE", ProfileAccess.PRIVATE, admin)).toBe(
      true,
    );
    expect(
      resolveReviewVisibility("FRIENDS", ProfileAccess.PRIVATE, admin),
    ).toBe(true);
  });
});
