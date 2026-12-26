import { Domain } from "@loomkeep/shared/enums";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appDestinations, resolveQuickLinks, webAddress } from "./quick-links";
import type { HomeGate } from "./widgets";

const gate: HomeGate = {
  isDomainEnabled: (d) => d === Domain.MEDIA,
  socialEnabled: false,
  gamificationEnabled: false,
  chatEnabled: true,
  isAdmin: false,
};

describe("resolveQuickLinks", () => {
  it("keeps app screens and web addresses, in order", () => {
    const out = resolveQuickLinks(
      [
        { kind: "url", url: "https://jellyfin.example.com", label: "Jellyfin" },
        { kind: "app", id: "calendar" },
      ],
      gate,
    );

    expect(out.map((l) => [l.href, l.external])).toEqual([
      ["https://jellyfin.example.com", true],
      ["/app/calendar", false],
    ]);
  });

  it("drops a screen the user can't reach and an unknown one", () => {
    const out = resolveQuickLinks(
      [
        { kind: "app", id: "games" },
        { kind: "app", id: "feed" },
        { kind: "app", id: "gone" },
      ],
      gate,
    );

    expect(out).toEqual([]);
  });

  it("never renders an address that isn't http(s)", () => {
    const out = resolveQuickLinks(
      [{ kind: "url", url: "javascript:alert(1)", label: "x" }],
      gate,
    );

    expect(out).toEqual([]);
  });
});

describe("appDestinations", () => {
  const ids = (over: Partial<HomeGate>) =>
    appDestinations({ ...gate, ...over }).map((d) => d.id);

  it("offers the calendar to whoever follows only games", () => {
    expect(ids({ isDomainEnabled: (d) => d === Domain.GAMES })).toContain(
      "calendar",
    );
  });

  it("offers Messages only where they are on", () => {
    expect(ids({ chatEnabled: true })).toContain("messages");
    expect(ids({ chatEnabled: false })).not.toContain("messages");
  });

  it("only leads to pages that exist, under ids the API accepts", () => {
    const every = appDestinations({
      isDomainEnabled: () => true,
      socialEnabled: true,
      gamificationEnabled: true,
      chatEnabled: true,
      isAdmin: true,
    });

    for (const { id, href } of every) {
      expect(id).toMatch(/^[a-z-]{1,32}$/);
      const { pathname } = new URL(href, "https://loomkeep.test");
      expect(existsSync(`src/routes${pathname}/+page.svelte`), href).toBe(true);
    }

    expect(new Set(every.map((d) => d.id)).size).toBe(every.length);
  });
});

it.each([
  ["letterboxd.com", "https://letterboxd.com"],
  [" http://192.168.1.4:8096/web ", "http://192.168.1.4:8096/web"],
  ["films", null],
  ["localhost:3000", null],
  ["javascript:alert(1)", null],
  ["two words.com", null],
])("reads %j as a web address: %j", (typed, address) => {
  expect(webAddress(typed)).toBe(address);
});
