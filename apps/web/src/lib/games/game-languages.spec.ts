import { describe, expect, it } from "vitest";
import {
  gameLanguageLevel,
  groupLanguages,
  viewerLanguageFirst,
} from "./game-languages";

const lang = (locale: string, kinds: string) => ({
  locale,
  interface: kinds.includes("i"),
  subtitles: kinds.includes("s"),
  audio: kinds.includes("a"),
});

describe("gameLanguageLevel", () => {
  it("says voiced when any variant of the language has audio", () => {
    expect(
      gameLanguageLevel([lang("fr-FR", "is"), lang("fr-CA", "a")], "fr"),
    ).toBe("full");
  });

  it("says text only without audio", () => {
    expect(gameLanguageLevel([lang("it-IT", "s")], "it")).toBe("text");
  });

  it("says not available when other languages are listed", () => {
    expect(gameLanguageLevel([lang("en-US", "isa")], "fr")).toBe("none");
  });

  it("says nothing when IGDB lists no language", () => {
    expect(gameLanguageLevel([], "fr")).toBeNull();
  });
});

describe("viewerLanguageFirst", () => {
  it("moves the viewer's language ahead, keeping the rest in order", () => {
    expect(
      viewerLanguageFirst(
        [lang("en-US", "i"), lang("ja-JP", "i"), lang("fr-FR", "i")],
        "fr",
      ).map((l) => l.locale),
    ).toEqual(["fr-FR", "en-US", "ja-JP"]);
  });
});

describe("groupLanguages", () => {
  it("puts the viewer's variants together, then what is fully or partly there", () => {
    const groups = groupLanguages(
      [
        lang("fr-CA", "a"),
        lang("en-US", "isa"),
        lang("fr-FR", "is"),
        lang("de-DE", "is"),
      ],
      "fr",
    );

    expect(groups.mine).toEqual({
      audio: true,
      subtitles: true,
      interface: true,
    });
    expect(groups.full.map((l) => l.locale)).toEqual(["en-US"]);
    expect(groups.partial.map((l) => l.locale)).toEqual(["de-DE"]);
  });

  it("says when the viewer's language is missing", () => {
    expect(groupLanguages([lang("en-US", "isa")], "fr").mine).toBeNull();
  });
});
