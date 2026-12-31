import { ErrorCode } from "@loomkeep/shared/catalog";
import { createHash } from "node:crypto";
import { vi } from "vitest";
import { makeConfig, providerHttp } from "../../test-utils/stubs";
import { PodcastIndexProvider } from "./podcast-index.provider";

const FEED = {
  podcastGuid: "9b024349-ccf0-5f69-a609-6b82873eab3c",
  title: " Batman University ",
  author: "Tony Sindelar",
  ownerName: "The Incomparable",
  description:
    "<p>A seasonal podcast about <b>you know who</b>.</p><p>Fun &amp; games</p>",
  artwork: "http://www.theincomparable.com/imgs/batman-3x.jpg",
  image: "https://www.theincomparable.com/imgs/batman.jpg",
  link: "https://www.theincomparable.com/batmanuniversity/",
  language: "en-US",
  categories: { "104": "Tv", "105": "Film" },
  medium: "podcast",
  dead: 0,
  newestItemPubdate: 1613394044,
};

function setup(body: unknown) {
  const fetchMock = vi.fn(
    async (_url: URL, _init: { headers: Record<string, string> }) =>
      Response.json(body),
  );
  vi.stubGlobal("fetch", fetchMock);
  const provider = new PodcastIndexProvider(
    providerHttp(),
    makeConfig({
      PODCASTINDEX_API_KEY: "KEY",
      PODCASTINDEX_API_SECRET: "SECRET",
    }),
  );
  return { provider, fetchMock };
}

describe("PodcastIndexProvider", () => {
  it("knows the index stopped at its limit, an unusable episode in the lot", async () => {
    const item = { title: "One", datePublished: 1_700_000_000 };
    const { provider } = setup({
      items: [
        { ...item, id: 1 },
        { ...item, id: 2, title: "" },
      ],
    });

    expect(await provider.getEpisodes("guid", { max: 2 })).toMatchObject({
      episodes: [{ title: "One" }],
      complete: false,
    });
    expect(await provider.getEpisodes("guid", { max: 3 })).toMatchObject({
      complete: true,
    });
  });

  it("asks for several shows' newest episode in one call", async () => {
    const { provider, fetchMock } = setup({
      feeds: [
        { podcastGuid: "a", newestItemPubdate: 1_700_000_000 },
        { podcastGuid: "b", newestItemPubdate: null },
      ],
    });

    expect(await provider.newestEpisodeDates(["a", "b", "c"])).toEqual(
      new Map([["a", new Date("2023-11-14T22:13:20.000Z")]]),
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: '["a","b","c"]',
      headers: { "Content-Type": "application/json", "X-Auth-Key": "KEY" },
    });
  });

  it("keeps one episode of each guid", async () => {
    const item = { title: "One", datePublished: 1_700_000_000, guid: "a" };
    const { provider } = setup({
      items: [
        { ...item, id: 1 },
        { ...item, id: 2, title: "One again" },
        { ...item, id: 3, guid: "b" },
      ],
    });

    const { episodes } = await provider.getEpisodes("guid");
    expect(episodes.map(({ guid, title }) => [guid, title])).toEqual([
      ["a", "One"],
      ["b", "One"],
    ]);
  });

  it("reads the HTML entities of a title, an author and a description", async () => {
    const { provider } = setup({
      feeds: [
        { ...FEED, title: "L&#8217;&eacute;t&eacute;", author: "A&amp;B" },
      ],
    });
    expect(await provider.search("été")).toMatchObject([
      { title: "L’été", author: "A&B" },
    ]);

    const { provider: other } = setup({
      items: [
        {
          id: 1,
          title: "Q&amp;A",
          description: "<p>&Agrave; suivre&hellip;</p>",
          datePublished: 1_700_000_000,
        },
      ],
    });
    expect((await other.getEpisodes("guid")).episodes).toMatchObject([
      { title: "Q&A", overview: "À suivre…" },
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("signs each request the way Podcast Index documents, and names itself", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-24T10:00:00.900Z") });
    const { provider, fetchMock } = setup({ feeds: [] });

    await provider.search("batman");

    const [url, { headers }] = fetchMock.mock.calls[0];
    const date = String(Date.UTC(2026, 11, 24, 10) / 1000);
    expect(url.pathname).toBe("/api/1.0/search/byterm");
    expect(url.searchParams.get("q")).toBe("batman");
    expect(headers).toMatchObject({
      "X-Auth-Key": "KEY",
      "X-Auth-Date": date,
      Authorization: createHash("sha1")
        .update(`KEYSECRET${date}`)
        .digest("hex"),
      "User-Agent": expect.stringMatching(/^Loomkeep\//),
    });
  });

  it("ranks the feeds trending in a language, regional tags included", async () => {
    const { provider, fetchMock } = setup({ feeds: [{ id: 7 }, { id: 3 }] });

    await expect(provider.trendingFeedIds("fr", 200)).resolves.toEqual([7, 3]);

    const [url] = fetchMock.mock.calls[0];
    expect(url.pathname).toBe("/api/1.0/podcasts/trending");
    expect(url.searchParams.get("max")).toBe("200");
    expect(url.searchParams.get("lang")?.split(",")).toEqual(
      expect.arrayContaining(["fr", "fr-fr", "fr-ca"]),
    );
  });

  it.each([
    ["a live show", FEED, FEED.podcastGuid],
    ["a dead feed", { ...FEED, dead: 1 }, undefined],
    ["a music feed", { ...FEED, medium: "music" }, undefined],
    ["an unknown feed", [], undefined],
  ])("reads the show of %s", async (_case, feed, sourceId) => {
    const { provider } = setup({ feed });

    expect((await provider.getShowOfFeed(7))?.sourceId).toBe(sourceId);
  });

  it("lists shows only: no dead feed, other medium, nameless feed or double", async () => {
    const { provider } = setup({
      feeds: [
        FEED,
        { ...FEED, title: "Same show, other feed" },
        { ...FEED, podcastGuid: "dead", dead: 1 },
        { ...FEED, podcastGuid: "album", medium: "music" },
        { ...FEED, podcastGuid: null },
        { ...FEED, podcastGuid: "untitled", title: "" },
        { podcastGuid: "bare", title: "Bare", medium: null },
      ],
    });

    const results = await provider.search("batman");

    expect(results).toEqual([
      {
        source: "PODCAST_INDEX",
        sourceId: FEED.podcastGuid,
        title: "Batman University",
        author: "Tony Sindelar",
        coverUrl: "https://www.theincomparable.com/imgs/batman-3x.jpg",
      },
      {
        source: "PODCAST_INDEX",
        sourceId: "bare",
        title: "Bare",
        author: null,
        coverUrl: null,
      },
    ]);
  });

  it("gives the addresses a title's feeds have or had, one show's together", async () => {
    const { provider, fetchMock } = setup({
      feeds: [
        { ...FEED, url: "https://new.example.org", originalUrl: "https://old" },
        { ...FEED, url: "https://double.example.org", originalUrl: null },
      ],
    });

    await expect(provider.searchByTitle("Batman")).resolves.toEqual([
      {
        summary: expect.objectContaining({ sourceId: FEED.podcastGuid }),
        feedUrls: [
          "https://new.example.org",
          "https://old",
          "https://double.example.org",
        ],
      },
    ]);
    expect(fetchMock.mock.calls[0][0].pathname).toBe("/api/1.0/search/bytitle");
  });

  it("reads a show's details, its description as plain text", async () => {
    const { provider } = setup({ feed: FEED });

    await expect(provider.getDetails(FEED.podcastGuid)).resolves.toMatchObject({
      externalIds: [{ source: "PODCAST_INDEX", externalId: FEED.podcastGuid }],
      overview: "A seasonal podcast about you know who.\nFun & games",
      genres: ["Tv", "Film"],
      language: "en-us",
      siteUrl: "https://www.theincomparable.com/batmanuniversity/",
      latestEpisodeAt: "2021-02-15T13:00:44.000Z",
    });
  });

  it("drops an address that isn't a web one: feeds are anyone's to write", async () => {
    const { provider } = setup({
      feed: {
        ...FEED,
        link: "javascript:alert(1)",
        artwork: "data:image/svg+xml,<svg/>",
      },
    });

    await expect(provider.getDetails("x")).resolves.toMatchObject({
      siteUrl: null,
      summary: { coverUrl: null },
    });
  });

  it("answers 404 for a show it doesn't know, sent as an empty list", async () => {
    const { provider } = setup({ status: "true", feed: [] });

    await expect(provider.getDetails("unknown")).rejects.toMatchObject({
      code: ErrorCode.CatalogItemNotFound,
    });
  });

  it("reads episodes as feeds write them: undated, dated ahead or misnumbered", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-24T10:00:00Z") });
    const episode = {
      id: 1,
      guid: "batman/19",
      title: " Bat-Mania ",
      description: "<p>Back in <b>session</b>.</p>",
      link: "http://www.theincomparable.com/batman/19/",
      enclosureUrl: "https://www.theincomparable.com/batman19.mp3",
      datePublished: Date.UTC(2026, 11, 20) / 1000,
      duration: 3120,
      season: 3,
      episode: 19,
      episodeType: "full",
    };
    const { provider, fetchMock } = setup({
      items: [
        { ...episode, id: 2, datePublished: Date.UTC(2027, 0, 1) / 1000 },
        episode,
        {
          ...episode,
          id: 3,
          guid: "",
          link: "javascript:alert(1)",
          duration: 0,
          season: 0,
          episode: 20261220001,
          episodeType: "Trailer",
        },
        { ...episode, id: 4, datePublished: 0 },
        { ...episode, id: 5, title: "" },
      ],
    });

    const { episodes } = await provider.getEpisodes("guid", {
      since: new Date("2026-12-01T00:00:00Z"),
    });

    expect(episodes).toEqual([
      {
        guid: "batman/19",
        title: "Bat-Mania",
        type: "FULL",
        publishedAt: new Date("2026-12-20T00:00:00Z"),
        durationSec: 3120,
        season: 3,
        number: 19,
        overview: "Back in session.",
        url: "https://www.theincomparable.com/batman/19/",
      },
      expect.objectContaining({
        guid: "3",
        type: "TRAILER",
        durationSec: null,
        season: null,
        number: null,
        url: "https://www.theincomparable.com/batman19.mp3",
      }),
    ]);
    const [url] = fetchMock.mock.calls[0];
    expect(url.pathname).toBe("/api/1.0/episodes/bypodcastguid");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      guid: "guid",
      max: "1000",
      since: String(Date.UTC(2026, 11, 1) / 1000),
    });
  });
});
