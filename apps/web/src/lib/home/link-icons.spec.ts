import { expect, it } from "vitest";
import { firstEmoji, linkIcon } from "./link-icons";

it("keeps one whole emoji of what was typed", () => {
  expect(firstEmoji("🎬")).toBe("🎬");
  expect(firstEmoji("film 🎬🍿")).toBe("🎬");
  expect(firstEmoji("🇫🇷")).toBe("🇫🇷");
  expect(firstEmoji("👨‍👩‍👧")).toBe("👨‍👩‍👧");
  expect(firstEmoji("abc 12")).toBeNull();
});

it("draws the stored icon or emoji, the globe otherwise", () => {
  expect(linkIcon("tv")).toEqual({ icon: "tv" });
  expect(linkIcon("🍿")).toEqual({ icon: "globe", emoji: "🍿" });
  expect(linkIcon("an old name")).toEqual({ icon: "globe" });
  expect(linkIcon(undefined)).toEqual({ icon: "globe" });
});
