import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { podcastFacts } from "./podcast-facts";

const NOTHING = {
  latestEpisodeAt: null,
  language: null,
  genres: [],
  siteUrl: null,
};

describe("podcastFacts", () => {
  it("lists only what the catalogue knows", () => {
    expect(podcastFacts(NOTHING)).toEqual([]);
  });

  it("names the language and shortens the website to its host", () => {
    expect(
      podcastFacts({
        ...NOTHING,
        language: "fr",
        siteUrl: "https://www.example.org/show?utm=1",
      }),
    ).toEqual([
      { label: m.common_language(), value: "French" },
      {
        label: m.podcast_website(),
        value: "example.org",
        href: "https://www.example.org/show?utm=1",
      },
    ]);
  });

  // A feed writes its own language tag: anything can come through.
  it("leaves out a language no one can read", () => {
    expect(podcastFacts({ ...NOTHING, language: "not a tag" })).toEqual([]);
  });
});
