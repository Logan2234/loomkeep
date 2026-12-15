import { mockFetchByUrl } from "../../test-utils/mock-fetch";
import { providerHttp } from "../../test-utils/stubs";
import { ListenBrainzProvider } from "./listenbrainz.provider";

const originalFetch = global.fetch;

describe("ListenBrainzProvider", () => {
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("maps the most listened albums, skipping those MusicBrainz doesn't know", async () => {
    const fn = mockFetchByUrl({
      "/1/stats/sitewide/release-groups": {
        payload: {
          release_groups: [
            {
              artist_name: "Radiohead",
              caa_release_mbid: "rel-1",
              release_group_mbid: "rg-1",
              release_group_name: "OK Computer",
            },
            {
              artist_name: "Unknown",
              caa_release_mbid: null,
              release_group_mbid: null,
              release_group_name: "Bootleg",
            },
            {
              artist_name: "Nirvana",
              caa_release_mbid: null,
              release_group_mbid: "rg-2",
              release_group_name: "Nevermind",
            },
          ],
        },
      },
    });

    const albums = await new ListenBrainzProvider(
      providerHttp(),
    ).mostListenedAlbums(50, 25);

    expect(String(fn.mock.calls[0][0])).toContain(
      "range=all_time&offset=50&count=25",
    );
    expect(albums).toEqual([
      {
        sourceId: "rg-1",
        title: "OK Computer",
        artist: "Radiohead",
        coverUrl: "https://coverartarchive.org/release/rel-1/front-250",
      },
      {
        sourceId: "rg-2",
        title: "Nevermind",
        artist: "Nirvana",
        coverUrl: "https://coverartarchive.org/release-group/rg-2/front-250",
      },
    ]);
  });

  it("answers no album past the end of the ranking", async () => {
    mockFetchByUrl({
      "/1/stats/sitewide/release-groups": { payload: { release_groups: [] } },
    });

    await expect(
      new ListenBrainzProvider(providerHttp()).mostListenedAlbums(5000, 50),
    ).resolves.toEqual([]);
  });
});
