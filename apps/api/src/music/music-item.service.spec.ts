import { Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { vi, type Mock } from "vitest";
import type { JobRunService } from "../jobs/job-run.service";
import type { PrismaService } from "../prisma/prisma.service";
import { makeConfig } from "../test-utils/stubs";
import { MusicItemService } from "./music-item.service";
import type { LocalMusicBrainzCatalog } from "./providers/local-musicbrainz.catalog";
import type {
  ProviderMusicCore,
  ProviderMusicDetails,
} from "./providers/music-provider.types";
import type { MusicBrainzProvider } from "./providers/musicbrainz.provider";
import type { WikipediaProvider } from "./providers/wikipedia.provider";

const details: ProviderMusicDetails = {
  summary: {
    source: "MUSICBRAINZ",
    sourceId: "mbid-42",
    title: "Some Album",
    artists: ["Someone"],
    year: 2020,
    coverUrl: null,
  },
  genres: [],
  albumType: null,
  trackCount: null,
  releaseDate: null,
  releaseDatePrecision: null,
  primaryArtistId: "artist-1",
  artistCredits: [{ id: "artist-1", name: "Someone", sortName: "Someone" }],
  wikidataId: "Q42",
  disambiguation: null,
  externalLinks: [],
  listenLinks: [],
  label: null,
  catalogNumber: null,
  tracks: [],
  totalDurationMs: null,
  externalIds: [{ source: "MUSICBRAINZ", externalId: "mbid-42" }],
} as unknown as ProviderMusicDetails;

const jobRunsStub = {
  record: vi.fn((_key: string, fn: () => Promise<unknown>) => fn()),
} as unknown as JobRunService;

function makeService(overrides: {
  musicExternalId?: unknown;
  getDetails?: Mock;
  summary?: Mock;
  genres?: Mock;
  staleItems?: { id: string }[];
  local?: Partial<Record<keyof LocalMusicBrainzCatalog, Mock>>;
  provider?: Record<string, Mock>;
}) {
  const prisma = {
    musicExternalId: {
      findUnique: vi.fn().mockResolvedValue(overrides.musicExternalId ?? null),
      upsert: vi.fn(),
    },
    musicItem: {
      create: vi.fn().mockResolvedValue({ id: "created" }),
      update: vi.fn().mockResolvedValue({ id: "updated" }),
      findMany: vi.fn().mockResolvedValue(overrides.staleItems ?? []),
      findUniqueOrThrow: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          id: where.id,
          canonicalSource: "MUSICBRAINZ",
          externalIds: [
            { source: "MUSICBRAINZ", externalId: `mbid-${where.id}` },
          ],
        }),
      ),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  } as unknown as PrismaService;
  const musicBrainzProvider = {
    getDetails: overrides.getDetails ?? vi.fn().mockResolvedValue(details),
    ...overrides.provider,
  } as unknown as MusicBrainzProvider;
  const local = {
    isReady: vi.fn().mockResolvedValue(false),
    ...overrides.local,
  } as unknown as LocalMusicBrainzCatalog;
  const wikipedia = {
    summary: overrides.summary ?? vi.fn().mockResolvedValue(null),
    genres: overrides.genres ?? vi.fn().mockResolvedValue([]),
  } as unknown as WikipediaProvider;
  const service = new MusicItemService(
    prisma,
    musicBrainzProvider,
    local,
    wikipedia,
    jobRunsStub,
    makeConfig({}),
  );
  return { service, prisma, musicBrainzProvider };
}

describe("MusicItemService.search", () => {
  it("answers no results but logs it when MusicBrainz fails", async () => {
    const warn = vi
      .spyOn(Logger.prototype, "warn")
      .mockImplementation(() => {});
    const { service, musicBrainzProvider } = makeService({});
    (musicBrainzProvider as unknown as { search: Mock }).search = vi
      .fn()
      .mockRejectedValue(new Error("MusicBrainz is down"));

    await expect(service.search("ok computer")).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("search"),
      expect.any(Error),
    );
    warn.mockRestore();
  });

  it("answers the same search again from memory, without MusicBrainz", async () => {
    const { service, musicBrainzProvider } = makeService({});
    const search = vi.fn().mockResolvedValue([details.summary]);
    (musicBrainzProvider as unknown as { search: Mock }).search = search;

    await service.search("OK  Computer");
    await expect(service.search("ok computer")).resolves.toEqual([
      details.summary,
    ]);

    expect(search).toHaveBeenCalledOnce();
  });

  it("asks MusicBrainz again after a failed search", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const { service, musicBrainzProvider } = makeService({});
    const search = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue([details.summary]);
    (musicBrainzProvider as unknown as { search: Mock }).search = search;

    await service.search("ok computer");
    await expect(service.search("ok computer")).resolves.toEqual([
      details.summary,
    ]);
    vi.restoreAllMocks();
  });
});

describe("MusicItemService.getLiveDetails / getExtras", () => {
  it("answers an album page again from memory, its extras included", async () => {
    const extraCoverImages = vi.fn().mockResolvedValue([]);
    const { service, musicBrainzProvider } = makeService({
      provider: { extraCoverImages },
    });

    await service.getLiveDetails("MUSICBRAINZ", "mbid-42");
    await service.getLiveDetails("MUSICBRAINZ", "mbid-42");
    await service.getExtras("MUSICBRAINZ", "mbid-42");
    await service.getExtras("MUSICBRAINZ", "mbid-42");

    expect(musicBrainzProvider.getDetails).toHaveBeenCalledOnce();
    expect(extraCoverImages).toHaveBeenCalledExactlyOnceWith("mbid-42");
  });

  it("keeps no extras a source failed to give: the next visit asks again", async () => {
    const extraCoverImages = vi.fn().mockResolvedValue(null);
    const { service } = makeService({ provider: { extraCoverImages } });

    await expect(service.getExtras("MUSICBRAINZ", "mbid-42")).resolves.toEqual({
      extraCoverImages: [],
    });
    await service.getExtras("MUSICBRAINZ", "mbid-42");

    expect(extraCoverImages).toHaveBeenCalledTimes(2);
  });

  it("keeps no partial copy: the next visit asks for the editions again", async () => {
    const getDetails = vi.fn().mockResolvedValue({ ...details, partial: true });
    const { service } = makeService({ getDetails });

    await service.getLiveDetails("MUSICBRAINZ", "mbid-42");
    await service.getLiveDetails("MUSICBRAINZ", "mbid-42");

    expect(getDetails).toHaveBeenCalledTimes(2);
  });
});

describe("MusicItemService.getWikipediaSummary", () => {
  const summary = {
    text: "An album.",
    url: "https://en.wikipedia.org/wiki/A",
    lang: "en",
  };

  it("reads the article once per language, a missing one included", async () => {
    const fetchSummary = vi
      .fn()
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce(null);
    const { service } = makeService({ summary: fetchSummary });

    await service.getWikipediaSummary("MUSICBRAINZ", "mbid-42", "en");
    await service.getWikipediaSummary("MUSICBRAINZ", "mbid-42", "en");
    await service.getWikipediaSummary("MUSICBRAINZ", "mbid-42", "fr");
    await expect(
      service.getWikipediaSummary("MUSICBRAINZ", "mbid-42", "fr"),
    ).resolves.toBeNull();

    expect(fetchSummary).toHaveBeenCalledTimes(2);
    expect(fetchSummary).toHaveBeenNthCalledWith(1, "Q42", "en");
  });

  it("answers none when Wikipedia fails, and asks again next time", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const fetchSummary = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue(summary);
    const { service } = makeService({ summary: fetchSummary });

    await expect(
      service.getWikipediaSummary("MUSICBRAINZ", "mbid-42", "en"),
    ).resolves.toBeNull();
    await expect(
      service.getWikipediaSummary("MUSICBRAINZ", "mbid-42", "en"),
    ).resolves.toEqual(summary);
    vi.restoreAllMocks();
  });

  it("asks nothing of Wikipedia for an album without a Wikidata item", async () => {
    const fetchSummary = vi.fn();
    const { service } = makeService({
      getDetails: vi.fn().mockResolvedValue({ ...details, wikidataId: null }),
      summary: fetchSummary,
    });

    await expect(
      service.getWikipediaSummary("MUSICBRAINZ", "mbid-42", "en"),
    ).resolves.toBeNull();
    expect(fetchSummary).not.toHaveBeenCalled();
  });
});

describe("MusicItemService.upsertFromSource", () => {
  it("returns the cached item without hitting the provider when within the TTL", async () => {
    const recentlySynced = {
      musicItem: { id: "m1", lastSyncedAt: new Date() },
    };
    const { service, musicBrainzProvider } = makeService({
      musicExternalId: recentlySynced,
    });

    const result = await service.upsertFromSource("MUSICBRAINZ", "mbid-42");

    expect(result).toBe(recentlySynced.musicItem);
    expect(musicBrainzProvider.getDetails).not.toHaveBeenCalled();
  });

  it("refetches from the provider when the cached item is past the TTL", async () => {
    const stale = {
      musicItem: {
        id: "m1",
        lastSyncedAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
      },
    };
    const { service, musicBrainzProvider } = makeService({
      musicExternalId: stale,
    });

    await service.upsertFromSource("MUSICBRAINZ", "mbid-42");

    expect(musicBrainzProvider.getDetails).toHaveBeenCalledWith("mbid-42");
  });

  it("fetches from the provider when there is no cached item", async () => {
    const { service, musicBrainzProvider, prisma } = makeService({
      musicExternalId: null,
    });

    await service.upsertFromSource("MUSICBRAINZ", "mbid-42");

    expect(musicBrainzProvider.getDetails).toHaveBeenCalledWith("mbid-42");
    expect(prisma.musicItem.create).toHaveBeenCalled();
  });
});

describe("MusicItemService.persistDetails", () => {
  it("creates a new music item when no external id reference exists yet", async () => {
    const { service, prisma } = makeService({ musicExternalId: null });

    await service.persistDetails("MUSICBRAINZ", details);

    expect(prisma.musicItem.create).toHaveBeenCalled();
    expect(prisma.musicItem.update).not.toHaveBeenCalled();
  });

  it("adopts the row a concurrent first track created instead of failing", async () => {
    const { service, prisma } = makeService({ musicExternalId: null });
    const winner = { id: "winner" };
    (prisma.musicItem.create as Mock).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    (prisma.musicExternalId.findUnique as Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ musicItem: winner });

    await expect(service.persistDetails("MUSICBRAINZ", details)).resolves.toBe(
      winner,
    );
  });

  it("keeps a partial refresh stale, without wiping the tracks it couldn't read", async () => {
    const { service, prisma } = makeService({
      musicExternalId: { musicItemId: "existing-1" },
    });

    await service.persistDetails("MUSICBRAINZ", { ...details, partial: true });

    const [[{ data }]] = (prisma.musicItem.update as Mock).mock.calls;
    expect(data).not.toHaveProperty("lastSyncedAt");
    expect(data).not.toHaveProperty("trackCount");
    expect(data).not.toHaveProperty("runtimeMin");
  });

  it("stores a partial first fetch as already stale", async () => {
    const { service, prisma } = makeService({ musicExternalId: null });

    await service.persistDetails("MUSICBRAINZ", { ...details, partial: true });

    const [[{ data }]] = (prisma.musicItem.create as Mock).mock.calls;
    expect(data.lastSyncedAt).toEqual(new Date(0));
  });

  it("refreshes the existing music item when an external id reference exists", async () => {
    const { service, prisma } = makeService({
      musicExternalId: { musicItemId: "existing-1" },
    });

    await service.persistDetails("MUSICBRAINZ", details);

    expect(prisma.musicItem.update).toHaveBeenCalledWith({
      where: { id: "existing-1" },
      data: expect.any(Object),
    });
    expect(prisma.musicItem.create).not.toHaveBeenCalled();
  });

  it("throws when the provider details carry no id for the given source", async () => {
    const { service } = makeService({});

    await expect(
      service.persistDetails("MUSICBRAINZ", {
        ...details,
        externalIds: [],
      }),
    ).rejects.toThrow(
      "Provider details for MUSICBRAINZ carry no MUSICBRAINZ id",
    );
  });
});

// A MusicBrainz correction never reached an album already tracked: music had
// no scheduled refresh (audit 2026-11-17, BUG-22).
describe("MusicItemService.refreshStale", () => {
  it("refetches every tracked album older than a week", async () => {
    const { service, prisma, musicBrainzProvider } = makeService({
      musicExternalId: { musicItemId: "a1" },
      staleItems: [{ id: "a1" }, { id: "a2" }],
    });
    (prisma.musicItem.update as Mock).mockResolvedValue({
      id: "a1",
      lastSyncedAt: new Date(),
    });

    expect(await service.refreshStale()).toBe(2);

    const [[query]] = (prisma.musicItem.findMany as Mock).mock.calls;
    expect(query.where.entries).toEqual({ some: {} });
    const [stale, upcoming] = query.where.AND[0].OR;
    expect(stale.lastSyncedAt.lt.getTime()).toBeLessThan(
      Date.now() - 6 * 24 * 60 * 60 * 1000,
    );
    // An album still to come is refreshed daily: its date can move.
    expect(upcoming.lastSyncedAt.lt.getTime()).toBeGreaterThan(
      Date.now() - 2 * 24 * 60 * 60 * 1000,
    );
    expect(upcoming.releaseDate.gte).toBeInstanceOf(Date);
    expect(musicBrainzProvider.getDetails).toHaveBeenCalledWith("mbid-a1");
    expect(musicBrainzProvider.getDetails).toHaveBeenCalledWith("mbid-a2");
  });

  it("sets aside for a cycle an album that failed, or came back without its tracks", async () => {
    const { service, prisma } = makeService({
      musicExternalId: { musicItemId: "a1" },
      staleItems: [{ id: "a1" }, { id: "a2" }, { id: "a3" }],
      getDetails: vi
        .fn()
        .mockRejectedValueOnce(new Error("rate limited"))
        .mockResolvedValueOnce({ ...details, partial: true })
        .mockResolvedValueOnce(details),
    });
    (prisma.musicItem.update as Mock)
      .mockResolvedValueOnce({ id: "a2", lastSyncedAt: new Date(0) })
      .mockResolvedValueOnce({ id: "a3", lastSyncedAt: new Date() });

    expect(await service.refreshStale()).toBe(1);
    expect(prisma.musicItem.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["a1", "a2"] } },
      data: { syncFailedAt: expect.any(Date) },
    });
  });
});

describe("MusicItemService — local MusicBrainz catalog (ADR 0008)", () => {
  const core: ProviderMusicCore = {
    ...details,
    genres: null,
    urlRelations: [],
  } as unknown as ProviderMusicCore;
  const ready = (extra: Record<string, Mock> = {}) => ({
    isReady: vi.fn().mockResolvedValue(true),
    ...extra,
  });

  it("searches the local catalog when it is ready", async () => {
    const found = [{ ...details.summary, title: "Local" }];
    const apiSearch = vi.fn();
    const { service } = makeService({
      local: ready({ search: vi.fn().mockResolvedValue(found) }),
      provider: { search: apiSearch },
    });

    expect(await service.search("local")).toEqual(found);
    expect(apiSearch).not.toHaveBeenCalled();
  });

  it("searches the live API when the local catalog fails", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const live = [{ ...details.summary, title: "Live" }];
    const { service } = makeService({
      local: ready({ search: vi.fn().mockRejectedValue(new Error("down")) }),
      provider: { search: vi.fn().mockResolvedValue(live) },
    });

    expect(await service.search("live")).toEqual(live);
  });

  it("reads the album locally and asks the API only for its editions", async () => {
    const withEditions = vi.fn().mockResolvedValue(details);
    const getDetails = vi.fn();
    const { service } = makeService({
      local: ready({ getCore: vi.fn().mockResolvedValue(core) }),
      provider: { withEditions },
      getDetails,
    });

    await service.getLiveDetails("MUSICBRAINZ" as never, "mbid-42");

    expect(withEditions).toHaveBeenCalledWith(core);
    expect(getDetails).not.toHaveBeenCalled();
  });

  it("asks the API for an album the local catalog doesn't know yet", async () => {
    const getDetails = vi.fn().mockResolvedValue(details);
    const { service } = makeService({
      local: ready({ getCore: vi.fn().mockResolvedValue(null) }),
      getDetails,
    });

    await service.getLiveDetails("MUSICBRAINZ" as never, "mbid-42");

    expect(getDetails).toHaveBeenCalledWith("mbid-42");
  });

  it("keeps an album's stored genres when the local catalog can't tell them", async () => {
    const { service, prisma } = makeService({});

    await service.persistDetails("MUSICBRAINZ" as never, {
      ...details,
      genres: null,
    });

    const data = (prisma.musicItem.create as Mock).mock.calls[0][0].data;
    expect(data).not.toHaveProperty("genres");
  });
});

describe("MusicItemService — genres from Wikidata (MUS-15)", () => {
  it("stores the album's Wikidata genres, not MusicBrainz's", async () => {
    const getDetails = vi
      .fn()
      .mockResolvedValue({ ...details, genres: null, wikidataId: "Q42" });
    const { service, prisma } = makeService({
      getDetails,
      genres: vi.fn().mockResolvedValue(["art rock"]),
    });

    await service.upsertFromSource("MUSICBRAINZ" as never, "mbid-42");

    const data = (prisma.musicItem.create as Mock).mock.calls[0][0].data;
    expect(data.genres).toEqual(["art rock"]);
  });

  it("stores no genre for an album without a Wikidata item", async () => {
    const genres = vi.fn();
    const { service, prisma } = makeService({
      getDetails: vi
        .fn()
        .mockResolvedValue({ ...details, genres: null, wikidataId: null }),
      genres,
    });

    await service.upsertFromSource("MUSICBRAINZ" as never, "mbid-42");

    expect(
      (prisma.musicItem.create as Mock).mock.calls[0][0].data.genres,
    ).toEqual([]);
    expect(genres).not.toHaveBeenCalled();
  });

  it("keeps the stored genres when Wikidata doesn't answer", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const { service, prisma } = makeService({
      getDetails: vi
        .fn()
        .mockResolvedValue({ ...details, genres: null, wikidataId: "Q42" }),
      genres: vi.fn().mockRejectedValue(new Error("down")),
    });

    await service.upsertFromSource("MUSICBRAINZ" as never, "mbid-42");

    expect(
      (prisma.musicItem.create as Mock).mock.calls[0][0].data,
    ).not.toHaveProperty("genres");
  });
});

describe("MusicItemService — an album's credited artists (MUS-30)", () => {
  it("stores the artists a new album credits, in order", async () => {
    const { service, prisma } = makeService({});

    await service.persistDetails("MUSICBRAINZ" as never, details);

    expect(
      (prisma.musicItem.create as Mock).mock.calls[0][0].data.credits,
    ).toEqual({
      create: [
        {
          position: 0,
          artistId: "artist-1",
          name: "Someone",
          sortName: "Someone",
        },
      ],
    });
  });

  it("replaces a refreshed album's credits", async () => {
    const { service, prisma } = makeService({
      musicExternalId: { musicItemId: "item-1" },
    });

    await service.persistDetails("MUSICBRAINZ" as never, details);

    expect(
      (prisma.musicItem.update as Mock).mock.calls[0][0].data.credits,
    ).toEqual({
      deleteMany: {},
      create: [
        {
          position: 0,
          artistId: "artist-1",
          name: "Someone",
          sortName: "Someone",
        },
      ],
    });
  });
});

describe("MusicItemService.findByBarcode (MUS-70)", () => {
  it("leads a disc's barcode to its album and format", async () => {
    const findByBarcode = vi
      .fn()
      .mockResolvedValue({ releaseGroupId: "rg-discovery", format: "CD" });
    const { service } = makeService({ provider: { findByBarcode } });

    await expect(service.findByBarcode("724384960650")).resolves.toEqual({
      source: "MUSICBRAINZ",
      sourceId: "rg-discovery",
      format: "CD",
    });
  });

  it("answers the barcode error for an unknown code, and asks nothing for a malformed one", async () => {
    const findByBarcode = vi.fn().mockResolvedValue(null);
    const { service } = makeService({ provider: { findByBarcode } });

    await expect(service.findByBarcode("0000000000000")).rejects.toMatchObject({
      code: "catalog.barcode_not_found",
    });
    await expect(service.findByBarcode("not-a-code")).rejects.toMatchObject({
      code: "catalog.barcode_not_found",
    });
    expect(findByBarcode).toHaveBeenCalledOnce();
  });
});

describe("MusicItemService.getTrackCredits (MUS-41)", () => {
  const credits = [
    {
      recordingId: "rec-1",
      credits: [
        {
          role: "PRODUCER" as const,
          detail: null,
          artists: [{ source: "musicbrainz" as const, id: "p", name: "P" }],
        },
      ],
    },
  ];

  it("reads the credits of the edition whose tracks the page shows, once", async () => {
    const trackCredits = vi.fn().mockResolvedValue(credits);
    const { service } = makeService({
      getDetails: vi.fn().mockResolvedValue({ ...details, releaseId: "rel-1" }),
      provider: { trackCredits },
    });

    await service.getTrackCredits("MUSICBRAINZ", "mbid-42");
    await expect(
      service.getTrackCredits("MUSICBRAINZ", "mbid-42"),
    ).resolves.toEqual(credits);

    expect(trackCredits).toHaveBeenCalledExactlyOnceWith("rel-1");
  });

  it("answers none when MusicBrainz fails, and asks again next time", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    const trackCredits = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue(credits);
    const { service } = makeService({
      getDetails: vi.fn().mockResolvedValue({ ...details, releaseId: "rel-1" }),
      provider: { trackCredits },
    });

    await expect(
      service.getTrackCredits("MUSICBRAINZ", "mbid-42"),
    ).resolves.toEqual([]);
    await expect(
      service.getTrackCredits("MUSICBRAINZ", "mbid-42"),
    ).resolves.toEqual(credits);
    vi.restoreAllMocks();
  });

  it("asks nothing when no edition is known", async () => {
    const trackCredits = vi.fn();
    const { service } = makeService({ provider: { trackCredits } });

    await expect(
      service.getTrackCredits("MUSICBRAINZ", "mbid-42"),
    ).resolves.toEqual([]);
    expect(trackCredits).not.toHaveBeenCalled();
  });
});
