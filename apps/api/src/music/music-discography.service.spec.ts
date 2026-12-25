import { Logger } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { MusicArtistService } from "./music-artist.service";
import { MusicBrowseService } from "./music-browse.service";
import { MusicDiscographyService } from "./music-discography.service";
import type { MusicItemService } from "./music-item.service";
import type { MusicLibraryService } from "./music-library.service";
import type { LocalMusicBrainzCatalog } from "./providers/local-musicbrainz.catalog";

const DAFT_PUNK = "056e4f3e-d505-4dad-8ec1-d04f521cbb56";

const album = (sourceId: string, year: number) => ({
  source: "MUSICBRAINZ" as const,
  sourceId,
  title: sourceId,
  artists: ["Daft Punk"],
  year,
  coverUrl: `https://coverartarchive.org/release-group/${sourceId}/front-250`,
  albumType: "Album",
});

const studio = [
  album("homework", 1997),
  album("discovery", 2001),
  album("human-after-all", 2005),
  album("ram", 2013),
];

function makeService({
  entries = [] as unknown[],
  ready = true as boolean | Error,
  statuses = new Map<string, string>(),
} = {}) {
  const prisma = {
    musicEntry: { findMany: vi.fn().mockResolvedValue(entries) },
  } as unknown as PrismaService;
  const items = {
    getLiveDetails: vi.fn().mockResolvedValue({
      artistRefs: [{ source: "musicbrainz", id: DAFT_PUNK, name: "Daft Punk" }],
    }),
  } as unknown as MusicItemService;
  const library = {
    statusesBySourceId: vi.fn().mockResolvedValue(statuses),
  } as unknown as MusicLibraryService;
  const artists = {
    studioAlbums: vi.fn().mockResolvedValue(studio),
  } as unknown as MusicArtistService;
  const local = {
    isReady:
      ready instanceof Error
        ? vi.fn().mockRejectedValue(ready)
        : vi.fn().mockResolvedValue(ready),
    studioAlbumsOf: vi.fn().mockResolvedValue(new Map([[DAFT_PUNK, studio]])),
  } as unknown as LocalMusicBrainzCatalog;
  return new MusicDiscographyService(
    prisma,
    items,
    library as unknown as MusicBrowseService,
    artists,
    local,
  );
}

const entry = (sourceId: string, status: string, updatedAt: string) => ({
  status,
  updatedAt: new Date(updatedAt),
  musicItem: {
    coverUrl: `https://coverartarchive.org/release-group/${sourceId}/front-250`,
    externalIds: [{ externalId: sourceId }],
    credits: [
      { artistId: DAFT_PUNK, name: "Daft Punk", sortName: "Daft Punk" },
    ],
  },
});

describe("MusicDiscographyService.getDiscography (MUS-32)", () => {
  it("lists the artist's studio albums oldest first, with the viewer's statuses", async () => {
    const service = makeService({
      statuses: new Map([
        ["homework", "LISTENED"],
        ["discovery", "LISTENING"],
      ]),
    });

    const card = await service.getDiscography("u1", "MUSICBRAINZ", "discovery");

    expect(card.artist?.name).toBe("Daft Punk");
    expect(card.albums.map((a) => [a.sourceId, a.status])).toEqual([
      ["homework", "LISTENED"],
      ["discovery", "LISTENING"],
      ["human-after-all", null],
      ["ram", null],
    ]);
  });
});

describe("MusicDiscographyService.getLibraryArtists (MUS-32)", () => {
  it("counts a library's artist through their studio albums, and names the next one", async () => {
    const service = makeService({
      entries: [
        entry("discovery", "LISTENED", "2026-12-17"),
        entry("homework", "LISTENED", "2026-12-10"),
        entry("alive-2007", "TO_LISTEN", "2026-12-01"),
      ],
    });

    const { catalog, artists } = await service.getLibraryArtists("u1");

    expect(catalog).toBe(true);
    expect(artists).toHaveLength(1);
    expect(artists[0]).toMatchObject({
      name: "Daft Punk",
      inLibrary: 3,
      lastActivityAt: new Date("2026-12-17").toISOString(),
      studio: {
        total: 4,
        listened: 2,
        listening: null,
        next: { sourceId: "human-after-all", status: null },
      },
    });
    expect(artists[0].coverUrls).toHaveLength(2);
  });

  it("gives no progress without the local catalog", async () => {
    const service = makeService({
      ready: false,
      entries: [entry("discovery", "LISTENED", "2026-12-17")],
    });

    const { catalog, artists } = await service.getLibraryArtists("u1");

    expect(catalog).toBe(false);
    expect(artists[0]).toMatchObject({ name: "Daft Punk", studio: null });
  });
});

describe("MusicDiscographyService — edge cases", () => {
  it("shows no card for an album without a known artist", async () => {
    const service = makeService();
    const items = (
      service as unknown as {
        items: { getLiveDetails: ReturnType<typeof vi.fn> };
      }
    ).items;
    items.getLiveDetails.mockResolvedValueOnce({ artistRefs: [] });

    expect(await service.getDiscography("u1", "MUSICBRAINZ", "x")).toEqual({
      artist: null,
      albums: [],
    });
  });

  it("gives no progress when the local catalog fails, rather than failing the view", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const service = makeService({
      entries: [entry("discovery", "LISTENED", "2026-12-17")],
    });
    const local = (
      service as unknown as {
        localCatalog: { studioAlbumsOf: ReturnType<typeof vi.fn> };
      }
    ).localCatalog;
    local.studioAlbumsOf.mockRejectedValueOnce(new Error("down"));

    const { catalog, artists } = await service.getLibraryArtists("u1");

    expect(catalog).toBe(false);
    expect(artists[0].studio).toBeNull();
  });
});

describe("MusicDiscographyService.getLibraryArtists — credits", () => {
  it("counts an artist once per album, and leaves Various Artists out", async () => {
    const twice = entry("discovery", "LISTENED", "2026-12-17");
    twice.musicItem.credits = [
      ...twice.musicItem.credits,
      ...twice.musicItem.credits,
      {
        artistId: "89ad4ac3-39f7-470e-963a-56509c546377",
        name: "Various Artists",
        sortName: "Various Artists",
      },
    ];
    const service = makeService({ entries: [twice] });

    const { artists } = await service.getLibraryArtists("u1");

    expect(artists.map((a) => [a.name, a.inLibrary])).toEqual([
      ["Daft Punk", 1],
    ]);
    expect(artists[0].coverUrls).toHaveLength(1);
  });
});

describe("MusicDiscographyService.getLibraryArtists — one album, two entries", () => {
  it("reads the album's status from its latest entry and shows its cover once", async () => {
    const service = makeService({
      entries: [
        entry("discovery", "LISTENED", "2026-12-17"),
        entry("discovery", "TO_LISTEN", "2026-12-01"),
      ],
    });

    const { artists } = await service.getLibraryArtists("u1");

    expect(artists[0].studio?.listened).toBe(1);
    expect(artists[0].coverUrls).toHaveLength(1);
  });
});

describe("MusicDiscographyService.getLibraryArtists — catalog check failing", () => {
  it("still lists the artists, without progress", async () => {
    const service = makeService({
      ready: new Error("connection refused"),
      entries: [entry("discovery", "LISTENED", "2026-12-17")],
    });

    const { catalog, artists } = await service.getLibraryArtists("u1");

    expect(catalog).toBe(false);
    expect(artists[0]).toMatchObject({ name: "Daft Punk", studio: null });
  });
});
