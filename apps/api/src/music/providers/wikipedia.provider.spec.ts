import { mockFetchByUrl } from "../../test-utils/mock-fetch";
import { providerHttp } from "../../test-utils/stubs";
import { WikipediaProvider } from "./wikipedia.provider";

const originalFetch = global.fetch;

const sitelinks = (links: Record<string, string>) => ({
  entities: {
    Q202996: {
      sitelinks: Object.fromEntries(
        Object.entries(links).map(([site, title]) => [site, { title }]),
      ),
    },
  },
});

describe("WikipediaProvider", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("reads the article in the reader's language", async () => {
    const fn = mockFetchByUrl([
      [
        "wikidata.org/w/api.php",
        sitelinks({ frwiki: "OK Computer (album)", enwiki: "OK Computer" }),
      ],
      [
        "fr.wikipedia.org/api/rest_v1/page/summary/OK%20Computer%20(album)",
        {
          type: "standard",
          extract: "OK Computer est le troisième album de Radiohead.",
          content_urls: {
            desktop: { page: "https://fr.wikipedia.org/wiki/OK_Computer" },
          },
        },
      ],
    ]);

    await expect(
      new WikipediaProvider(providerHttp()).summary("Q202996", "fr"),
    ).resolves.toEqual({
      text: "OK Computer est le troisième album de Radiohead.",
      url: "https://fr.wikipedia.org/wiki/OK_Computer",
      lang: "fr",
    });
    expect(String(fn.mock.calls[0][0])).toContain("sitefilter=frwiki%7Cenwiki");
  });

  it("falls back to English when the language has no article", async () => {
    mockFetchByUrl([
      ["wikidata.org/w/api.php", sitelinks({ enwiki: "OK Computer" })],
      [
        "en.wikipedia.org/api/rest_v1/page/summary/OK%20Computer",
        {
          type: "standard",
          extract: "OK Computer is the third album by Radiohead.",
          content_urls: {
            desktop: { page: "https://en.wikipedia.org/wiki/OK_Computer" },
          },
        },
      ],
    ]);

    await expect(
      new WikipediaProvider(providerHttp()).summary("Q202996", "it"),
    ).resolves.toMatchObject({ lang: "en" });
  });

  it("answers no summary for an item Wikidata doesn't know", async () => {
    mockFetchByUrl([["wikidata.org/w/api.php", { entities: {} }]]);

    await expect(
      new WikipediaProvider(providerHttp()).summary("Q202996", "fr"),
    ).resolves.toBeNull();
  });

  it("answers no summary without an article or for a disambiguation page", async () => {
    mockFetchByUrl([["wikidata.org/w/api.php", sitelinks({})]]);
    await expect(
      new WikipediaProvider(providerHttp()).summary("Q202996", "fr"),
    ).resolves.toBeNull();

    mockFetchByUrl([
      ["wikidata.org/w/api.php", sitelinks({ frwiki: "Discovery" })],
      [
        "fr.wikipedia.org/api/rest_v1/page/summary/Discovery",
        { type: "disambiguation", extract: "Discovery peut désigner…" },
      ],
    ]);
    await expect(
      new WikipediaProvider(providerHttp()).summary("Q202996", "fr"),
    ).resolves.toBeNull();
  });
});

describe("WikipediaProvider.genres", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("names the album's Wikidata genres in English", async () => {
    const genre = (id: string) => ({
      mainsnak: { datavalue: { value: { id } } },
    });
    mockFetchByUrl([
      [
        "props=claims",
        {
          entities: {
            Q202996: {
              claims: { P136: [genre("Q11366"), genre("Q187760")] },
            },
          },
        },
      ],
      [
        "props=labels",
        {
          entities: {
            Q11366: { labels: { en: { value: "alternative rock" } } },
            Q187760: { labels: { en: { value: "art rock" } } },
          },
        },
      ],
    ]);

    await expect(
      new WikipediaProvider(providerHttp()).genres("Q202996"),
    ).resolves.toEqual(["alternative rock", "art rock"]);
  });

  it("answers none, in one call, for an album Wikidata gives no genre", async () => {
    const fn = mockFetchByUrl([
      ["props=claims", { entities: { Q1: { claims: {} } } }],
    ]);

    await expect(
      new WikipediaProvider(providerHttp()).genres("Q1"),
    ).resolves.toEqual([]);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("WikipediaProvider.genres — gaps in Wikidata", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("skips a genre statement without a value, and a genre without an English name", async () => {
    mockFetchByUrl([
      [
        "props=claims",
        {
          entities: {
            Q1: {
              claims: {
                P136: [
                  { mainsnak: {} },
                  { mainsnak: { datavalue: { value: { id: "Q11366" } } } },
                  { mainsnak: { datavalue: { value: { id: "Q999" } } } },
                ],
              },
            },
          },
        },
      ],
      [
        "props=labels",
        {
          entities: {
            Q11366: { labels: { en: { value: "alternative rock" } } },
            Q999: { labels: {} },
          },
        },
      ],
    ]);

    await expect(
      new WikipediaProvider(providerHttp()).genres("Q1"),
    ).resolves.toEqual(["alternative rock"]);
  });
});
