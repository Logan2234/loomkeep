import { describe, expect, it, vi } from "vitest";
import { MusicArtistService } from "./music-artist.service";
import type { LocalMusicBrainzCatalog } from "./providers/local-musicbrainz.catalog";
import type {
  ArtistReleaseGroup,
  ProviderMusicArtist,
} from "./providers/music-provider.types";
import type { MusicBrainzProvider } from "./providers/musicbrainz.provider";
import type { WikipediaProvider } from "./providers/wikipedia.provider";

const group = (
  sourceId: string,
  albumType: string | null,
  secondaryTypes: string[] = [],
  firstReleaseDate: string | null = "2001-03",
): ArtistReleaseGroup => ({
  summary: {
    source: "MUSICBRAINZ",
    sourceId,
    title: sourceId,
    artists: ["Daft Punk"],
    year: firstReleaseDate ? Number(firstReleaseDate.slice(0, 4)) : null,
    coverUrl: `https://coverartarchive.org/release-group/${sourceId}/front-250`,
    albumType,
  },
  secondaryTypes,
  firstReleaseDate,
  releaseCount: 3,
});

const daftPunk: ProviderMusicArtist = {
  id: "056e4f3e-d505-4dad-8ec1-d04f521cbb56",
  name: "Daft Punk",
  type: "Group",
  begin: "1993",
  end: "2021-02-22",
  wikidataId: "Q185828",
  releaseGroups: [
    group("homework", "Album", [], "1997-01-20"),
    group("discovery", "Album", [], "2001-03-12"),
    group("alive", "Album", ["Live"]),
    group("musique", "Album", ["Compilation"]),
    group("one-more-time", "Single"),
    group("daft-club", "Album", ["Remix"], "2003-12"),
    group("tron", "Album", ["Soundtrack"], "2010-12"),
    group("interview", "Other", ["Interview"]),
    group("ep", "EP", [], null),
  ],
};

function makeService({
  ready = true,
  local = daftPunk as ProviderMusicArtist | null,
}: { ready?: boolean; local?: ProviderMusicArtist | null } = {}) {
  const live = vi.fn().mockResolvedValue({ ...daftPunk, name: "Live" });
  const service = new MusicArtistService(
    {
      isReady: vi.fn().mockResolvedValue(ready),
      getArtist: vi.fn().mockResolvedValue(local),
    } as unknown as LocalMusicBrainzCatalog,
    { getArtist: live } as unknown as MusicBrainzProvider,
    {
      image: vi.fn().mockResolvedValue({
        url: "https://upload.wikimedia.org/daft-punk.jpg",
        pageUrl: "https://commons.wikimedia.org/wiki/File:Daft_Punk.jpg",
        author: "Sony Music",
        license: "CC BY 4.0",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0",
      }),
      summary: vi.fn().mockResolvedValue({
        text: "Daft Punk est un groupe français.",
        url: "https://fr.wikipedia.org/wiki/Daft_Punk",
        lang: "fr",
      }),
    } as unknown as WikipediaProvider,
  );
  return { service, live };
}

describe("MusicArtistService.getArtistPage", () => {
  it("sorts the discography by kind, albums first and singles last", async () => {
    const page = await makeService().service.getArtistPage(daftPunk.id, "fr");

    expect(
      page.groups.map((g) => [g.key, g.works.map((w) => w.sourceId)]),
    ).toEqual([
      ["ALBUMS", ["homework", "discovery", "daft-club", "tron"]],
      ["EPS", ["ep"]],
      ["LIVE", ["alive"]],
      ["COMPILATIONS", ["musique"]],
      ["SINGLES", ["one-more-time"]],
    ]);
    expect(page.knownFor).toBe("ALBUMS");
  });

  it("gives a band its dates, its Commons photo and its Wikipedia introduction, credited", async () => {
    const page = await makeService().service.getArtistPage(daftPunk.id, "fr");

    expect(page).toMatchObject({
      source: "musicbrainz",
      name: "Daft Punk",
      isGroup: true,
      birthday: "1993",
      deathday: "2021-02-22",
      photoUrl: "https://upload.wikimedia.org/daft-punk.jpg",
      photoCredit: { author: "Sony Music", license: "CC BY 4.0" },
      description: "Daft Punk est un groupe français.",
      descriptionSource: {
        url: "https://fr.wikipedia.org/wiki/Daft_Punk",
        lang: "fr",
      },
    });
    expect(page.groups[0].works[0]).toMatchObject({
      domain: "MUSIC",
      releaseDate: "1997-01-20",
      editionCount: 3,
      kind: "WORK",
    });
  });

  it("asks the live API for an artist the local catalog doesn't know", async () => {
    const { service, live } = makeService({ local: null });

    expect((await service.getArtistPage(daftPunk.id, "fr")).name).toBe("Live");
    expect(live).toHaveBeenCalledWith(daftPunk.id);
  });
});

describe("MusicArtistService.searchArtists (MUS-33)", () => {
  const match = (name: string) => ({
    id: name,
    name,
    releaseGroupCount: 1,
    score: null,
    topReleaseGroup: null,
  });

  function searchService(ready: boolean, local: () => Promise<unknown>) {
    const live = vi.fn().mockResolvedValue([match("Live")]);
    const service = new MusicArtistService(
      {
        isReady: vi.fn().mockResolvedValue(ready),
        searchArtists: vi.fn(local),
      } as unknown as LocalMusicBrainzCatalog,
      { searchArtists: live } as unknown as MusicBrainzProvider,
      {} as WikipediaProvider,
    );
    return { service, live };
  }

  it("searches the local catalog when it is ready", async () => {
    const { service, live } = searchService(true, async () => [match("Local")]);

    expect((await service.searchArtists("daft"))[0].name).toBe("Local");
    expect(live).not.toHaveBeenCalled();
  });

  it("asks the live API without a catalog, or when the catalog fails", async () => {
    const absent = searchService(false, async () => []);
    const failing = searchService(true, async () => {
      throw new Error("down");
    });

    expect((await absent.service.searchArtists("daft"))[0].name).toBe("Live");
    expect((await failing.service.searchArtists("daft"))[0].name).toBe("Live");
  });
});

describe("MusicArtistService.studioAlbums (MUS-32)", () => {
  const homework = group("homework", "Album", [], "1997-01-20").summary;

  function studioService(ready: boolean) {
    const studioAlbumsOf = vi.fn(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve(new Map([[daftPunk.id, [homework]]])), 0),
        ),
    );
    const liveStudioAlbums = vi.fn().mockResolvedValue([homework]);
    const service = new MusicArtistService(
      {
        isReady: vi.fn().mockResolvedValue(ready),
        studioAlbumsOf,
      } as unknown as LocalMusicBrainzCatalog,
      { studioAlbums: liveStudioAlbums } as unknown as MusicBrainzProvider,
      {} as WikipediaProvider,
    );
    return { service, studioAlbumsOf, liveStudioAlbums };
  }

  it("reads them with the catalog's studio album query, not the capped artist page", async () => {
    const { service, studioAlbumsOf } = studioService(true);

    expect(await service.studioAlbums(daftPunk.id)).toEqual([homework]);
    expect(studioAlbumsOf).toHaveBeenCalledWith([daftPunk.id]);
  });

  it("asks once for simultaneous visits, then remembers the answer", async () => {
    const { service, studioAlbumsOf } = studioService(true);

    await Promise.all([
      service.studioAlbums(daftPunk.id),
      service.studioAlbums(daftPunk.id),
    ]);
    await service.studioAlbums(daftPunk.id);

    expect(studioAlbumsOf).toHaveBeenCalledOnce();
  });

  it("asks the live API's paged albums without the catalog", async () => {
    const { service, liveStudioAlbums } = studioService(false);

    expect(await service.studioAlbums(daftPunk.id)).toEqual([homework]);
    expect(liveStudioAlbums).toHaveBeenCalledWith(daftPunk.id);
  });
});
