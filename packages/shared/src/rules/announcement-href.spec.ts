import { describe, expect, it } from "vitest";
import {
  isExternalAnnouncementHref,
  isSafeAnnouncementHref,
} from "./announcement-href";

describe("isSafeAnnouncementHref", () => {
  it("accepts a site path or an http(s) URL", () => {
    expect(isSafeAnnouncementHref("/app/feed")).toBe(true);
    expect(isSafeAnnouncementHref("https://status.loomkeep.app")).toBe(true);
    expect(isSafeAnnouncementHref("http://localhost:3000")).toBe(true);
  });

  it("refuses what would run a script or leave through an open redirect", () => {
    expect(isSafeAnnouncementHref("javascript:alert(1)")).toBe(false);
    expect(isSafeAnnouncementHref("//evil.example")).toBe(false);
    expect(isSafeAnnouncementHref("status")).toBe(false);
  });
});

describe("isExternalAnnouncementHref", () => {
  it("opens only other sites in a new tab", () => {
    expect(isExternalAnnouncementHref("/app/feed")).toBe(false);
    expect(isExternalAnnouncementHref("https://status.loomkeep.app")).toBe(
      true,
    );
  });
});
