import { vi } from "vitest";
import type { BookItemService } from "../books/book-item.service";
import type { GameItemService } from "../games/game-item.service";
import type { MediaItemService } from "../media/media-item.service";
import type { MusicItemService } from "../music/music-item.service";
import type { PodcastItemService } from "../podcasts/podcast-item.service";
import { WorkPageService } from "./work-page.service";

const cached = {
  id: "row-1",
  title: "Dune",
  coverUrl: "https://img/dune.jpg",
  releaseDate: new Date("2021-09-15T00:00:00Z"),
};

function makeService() {
  const media = {
    upsertFromSource: vi
      .fn()
      .mockResolvedValue({ ...cached, type: "SERIES", isAdult: false }),
  };
  const games = {
    upsertFromSource: vi.fn().mockResolvedValue({ ...cached, isAdult: true }),
  };
  const books = {
    upsertFromSource: vi.fn().mockResolvedValue({ ...cached, isAdult: false }),
  };
  // Music rows carry no maturity flag.
  const music = {
    upsertFromSource: vi.fn().mockResolvedValue({ ...cached }),
  };
  // Nor do podcast rows, or a release date.
  const podcasts = {
    upsertFromSource: vi.fn().mockResolvedValue({
      id: "row-1",
      title: "Radiolab",
      coverUrl: null,
    }),
  };
  const service = new WorkPageService(
    media as unknown as MediaItemService,
    games as unknown as GameItemService,
    books as unknown as BookItemService,
    music as unknown as MusicItemService,
    podcasts as unknown as PodcastItemService,
  );
  return { service, media, games, books, music, podcasts };
}

describe("WorkPageService.cache", () => {
  it("caches a podcast page, which has no year", async () => {
    const { service, podcasts } = makeService();

    const work = await service.cache("/app/podcasts/guid-1");

    expect(podcasts.upsertFromSource).toHaveBeenCalledWith(
      "PODCAST_INDEX",
      "guid-1",
    );
    expect(work).toMatchObject({
      targetType: "PODCAST",
      kind: "PODCAST",
      title: "Radiolab",
      year: null,
      isAdult: false,
    });
  });

  it("caches a film, series or anime page through TMDB with its type", async () => {
    const { service, media } = makeService();

    const work = await service.cache("/app/media/series/1399");

    expect(media.upsertFromSource).toHaveBeenCalledWith(
      "TMDB",
      "1399",
      "SERIES",
    );
    expect(work).toEqual({
      targetType: "MEDIA",
      targetId: "row-1",
      kind: "SERIES",
      title: "Dune",
      imageUrl: "https://img/dune.jpg",
      href: "/app/media/series/1399",
      year: 2021,
      isAdult: false,
    });
  });

  it.each([
    ["/app/games/11737", "games", "IGDB", "GAME"],
    ["/app/books/OL45804W", "books", "OPEN_LIBRARY", "BOOK"],
    ["/app/music/4b5c-9a0e", "music", "MUSICBRAINZ", "MUSIC"],
  ] as const)(
    "caches %s through its domain's source",
    async (href, domain, source, targetType) => {
      const fixture = makeService();

      const work = await fixture.service.cache(href);

      expect(fixture[domain].upsertFromSource).toHaveBeenCalledWith(
        source,
        href.split("/").at(-1),
      );
      expect(work).toMatchObject({ targetType, kind: targetType, href });
    },
  );

  it("keeps a game's maturity flag, and reads a music row as never adult", async () => {
    const { service } = makeService();

    expect(await service.cache("/app/games/1")).toMatchObject({
      isAdult: true,
    });
    expect(await service.cache("/app/music/1")).toMatchObject({
      isAdult: false,
    });
  });

  it("gives no year for a work without a release date", async () => {
    const { service, books } = makeService();
    books.upsertFromSource.mockResolvedValue({
      ...cached,
      releaseDate: null,
      isAdult: false,
    });

    expect(await service.cache("/app/books/OL1W")).toMatchObject({
      year: null,
    });
  });

  it.each([
    "/app/media/person/525",
    "/app/media/series/1399/season/1",
    "/app/media/series/1399?tab=cast",
    "/app/games/",
    "/app/games/11737/",
    "/app/lists/abc",
    "https://loomkeep.app/app/games/11737",
    "/app/games/a b",
  ])("names no work for %s", async (href) => {
    const { service, media, games, books, music } = makeService();

    expect(await service.cache(href)).toBeNull();

    for (const domain of [media, games, books, music]) {
      expect(domain.upsertFromSource).not.toHaveBeenCalled();
    }
  });

  it("lets a catalogue failure through", async () => {
    const { service, games } = makeService();
    games.upsertFromSource.mockRejectedValue(new Error("IGDB down"));

    await expect(service.cache("/app/games/1")).rejects.toThrow("IGDB down");
  });
});
