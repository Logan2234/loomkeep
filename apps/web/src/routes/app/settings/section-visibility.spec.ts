import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SETTINGS_SECTIONS } from "./nav";
import { isSectionVisible } from "./section-visibility";

const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

const streaming = SETTINGS_SECTIONS.find((s) => s.slug === "streaming")!;

afterEach(() => {
  auth.user = null;
  instance.hosted = true;
});

describe("isSectionVisible", () => {
  // "My services" holds the video platforms and the music services.
  it("shows my services while either video or music is on", () => {
    auth.user = { enabledDomains: ["BOOKS"] } as unknown as UserDto;
    expect(isSectionVisible(streaming)).toBe(false);

    auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
    expect(isSectionVisible(streaming)).toBe(true);

    auth.user = { enabledDomains: ["MUSIC"] } as unknown as UserDto;
    expect(isSectionVisible(streaming)).toBe(true);
  });
});

describe("support section", () => {
  const support = SETTINGS_SECTIONS.find((s) => s.slug === "support")!;

  it("is everyone's on loomkeep.app, the admins' on a self-host", () => {
    auth.user = { role: "USER" } as unknown as UserDto;
    expect(isSectionVisible(support)).toBe(true);

    instance.hosted = false;
    expect(isSectionVisible(support)).toBe(false);

    auth.user = { role: "ADMIN" } as unknown as UserDto;
    expect(isSectionVisible(support)).toBe(true);
  });
});
