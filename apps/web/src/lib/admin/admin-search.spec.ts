import { VISIBLE_ADMIN_NAV_GROUPS } from "#lib/constants/admin-nav.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchAdminSections } from "./admin-search";

const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

describe("admin section search", () => {
  it("finds settings by a control keyword and users by invitations", () => {
    expect(
      searchAdminSections("quotas")
        .flatMap((group) => group.items)
        .some((item) => item.href === "/app/admin/settings"),
    ).toBe(true);
    expect(
      searchAdminSections("invitations")
        .flatMap((group) => group.items)
        .map((item) => item.href),
    ).toContain("/app/admin/users");
  });
  it("returns no sections for an unmatched query", () => {
    expect(searchAdminSections("zzzz-no-match")).toEqual([]);
  });
});

describe("admin navigation", () => {
  const hrefs = () =>
    VISIBLE_ADMIN_NAV_GROUPS.flatMap((group) => group.items).map(
      (item) => item.href,
    );

  beforeEach(() => {
    instance.hosted = true;
    appConfig.socialEnabled = true;
  });

  it("lists the newsletter and the reports on loomkeep.app", () => {
    expect(hrefs()).toContain("/app/admin/newsletter");
    expect(hrefs()).toContain("/app/admin/reports");
  });

  it("drops the newsletter on a self-host, and reports with social off", () => {
    instance.hosted = false;
    appConfig.socialEnabled = false;

    expect(hrefs()).not.toContain("/app/admin/newsletter");
    expect(hrefs()).not.toContain("/app/admin/reports");
  });
});
