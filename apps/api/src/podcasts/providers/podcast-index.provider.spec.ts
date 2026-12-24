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
});
