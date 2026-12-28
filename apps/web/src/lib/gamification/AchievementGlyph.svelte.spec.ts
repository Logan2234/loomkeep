import { render } from "@testing-library/svelte";
import { expect, it } from "vitest";
import messages from "../../../messages/en/gamification.json";
import { ACHIEVEMENT_GLYPHS } from "./achievement-glyphs";
import AchievementGlyph from "./AchievementGlyph.svelte";

const MASKED = "secret_locked";

it("gives every achievement a picture", () => {
  const named = Object.keys(messages).flatMap(
    (key) => /^gamification_(.+)_name$/.exec(key)?.[1] ?? [],
  );

  expect(ACHIEVEMENT_GLYPHS.toSorted()).toEqual(
    named.filter((name) => name !== MASKED).toSorted(),
  );
});

it("never draws the same picture twice", () => {
  const drawings = ACHIEVEMENT_GLYPHS.map((name) => {
    const { container, unmount } = render(AchievementGlyph, { name });
    const paths = [...container.querySelectorAll("svg *")].map((shape) =>
      ["d", "cx", "cy", "r", "x", "y", "width", "height"]
        .map((attribute) => shape.getAttribute(attribute))
        .join(),
    );
    unmount();
    return paths.join("|");
  });

  expect(drawings).not.toContain("");
  expect(new Set(drawings).size).toBe(ACHIEVEMENT_GLYPHS.length);
});
