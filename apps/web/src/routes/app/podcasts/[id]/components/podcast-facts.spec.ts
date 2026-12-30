import { m } from "#lib/paraglide/messages.js";
import { formatRuntime } from "#lib/ui/format.js";
import { describe, expect, it } from "vitest";
import { podcastFacts } from "./podcast-facts";

const NOTHING = {
  latestEpisodeAt: null,
  language: null,
  genres: [],
  siteUrl: null,
};

const UNKNOWN = { rhythm: null, usualSec: null };

describe("podcastFacts", () => {
  it("lists only what the catalogue knows", () => {
    expect(podcastFacts(NOTHING, UNKNOWN)).toEqual([]);
  });

  it("names the language and shortens the website to its host", () => {
    expect(
      podcastFacts(
        {
          ...NOTHING,
          language: "fr",
          siteUrl: "https://www.example.org/show?utm=1",
        },
        UNKNOWN,
      ),
    ).toEqual([
      { label: m.common_language(), value: "French" },
      {
        label: m.podcast_website(),
        value: "example.org",
        href: "https://www.example.org/show?utm=1",
      },
    ]);
  });

  it("tells its pace and names its categories", () => {
    expect(
      podcastFacts(
        { ...NOTHING, genres: ["Society & Culture"] },
        { rhythm: "Every week", usualSec: 2580 },
      ),
    ).toEqual([
      { label: m.podcast_rhythm(), value: "Every week" },
      { label: m.podcast_usual_length(), value: formatRuntime(43) },
      {
        label: m.podcast_categories(),
        value: m.work_genre_society_culture(),
      },
    ]);
  });

  // A feed writes its own language tag: anything can come through.
  it("leaves out a language no one can read", () => {
    expect(
      podcastFacts({ ...NOTHING, language: "not a tag" }, UNKNOWN),
    ).toEqual([]);
  });
});
