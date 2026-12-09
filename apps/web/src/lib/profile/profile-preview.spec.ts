import { ProfilePreviewAudience } from "@loomkeep/shared/enums";
import { describe, expect, it } from "vitest";
import { profilePreviewHref, resolveProfilePreview } from "./profile-preview";

const { STRANGER, FRIEND } = ProfilePreviewAudience;

describe("resolveProfilePreview", () => {
  it("follows the link's audience when the profile offers it", () => {
    expect(resolveProfilePreview("friend", [STRANGER, FRIEND])).toBe(FRIEND);
  });

  it("falls back to the first offered audience otherwise", () => {
    expect(resolveProfilePreview("friend", [STRANGER])).toBe(STRANGER);
    expect(resolveProfilePreview(null, [STRANGER, FRIEND])).toBe(STRANGER);
    expect(resolveProfilePreview("follower", [STRANGER])).toBe(STRANGER);
  });

  it("offers nothing to preview for a Figurant", () => {
    expect(resolveProfilePreview("stranger", [])).toBeUndefined();
  });
});

describe("profilePreviewHref", () => {
  it("links to the profile page with the audience as a lowercase ?as=", () => {
    expect(profilePreviewHref("camille", FRIEND)).toBe(
      "/app/u/camille?as=friend",
    );
  });
});
