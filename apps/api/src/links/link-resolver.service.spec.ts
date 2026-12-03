import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { vi } from "vitest";
import type { OpenLibraryProvider } from "../books/providers/open-library.provider";
import { AppException } from "../common/app.exception";
import type { IgdbProvider } from "../games/providers/igdb.provider";
import type { TmdbProvider } from "../media/providers/tmdb.provider";
import type { MusicBrainzProvider } from "../music/providers/musicbrainz.provider";
import type { PrismaService } from "../prisma/prisma.service";
import { LinkResolverService } from "./link-resolver.service";

function makeResolver(overrides: {
  tmdb?: Partial<TmdbProvider>;
  /** The work a migrated AniList id now belongs to, if any. */
  migrated?: unknown;
  igdb?: Partial<IgdbProvider>;
  openLibrary?: Partial<OpenLibraryProvider>;
  musicBrainz?: Partial<MusicBrainzProvider>;
}) {
  const config = {
    get: (key: string) =>
      key === "WEB_ORIGIN"
        ? "https://tracker.example.org, http://localhost:5173"
        : undefined,
  } as unknown as ConfigService;
  return new LinkResolverService(
    config,
    {
      mediaItem: {
        findFirst: vi.fn().mockResolvedValue(overrides.migrated ?? null),
      },
    } as unknown as PrismaService,
    (overrides.tmdb ?? {}) as TmdbProvider,
    (overrides.igdb ?? {}) as IgdbProvider,
    (overrides.openLibrary ?? {}) as OpenLibraryProvider,
    (overrides.musicBrainz ?? {}) as MusicBrainzProvider,
  );
}

describe("LinkResolverService", () => {
  it("maps a link carrying Loomkeep's own route id without any lookup", async () => {
    const resolver = makeResolver({});

    await expect(
      resolver.resolve("https://www.themoviedb.org/tv/95396-severance"),
    ).resolves.toEqual({ domain: "MEDIA", href: "/app/media/series/95396" });
  });

  it("finds an IMDb title among series with a single TMDB lookup", async () => {
    const findByImdbId = vi.fn().mockResolvedValue({
      movie: null,
      series: { type: "SERIES", sourceId: "95396" },
      episode: null,
    });
    const resolver = makeResolver({ tmdb: { findByImdbId } });

    await expect(
      resolver.resolve("https://www.imdb.com/title/tt11280740/"),
    ).resolves.toEqual({ domain: "MEDIA", href: "/app/media/series/95396" });
    expect(findByImdbId).toHaveBeenCalledTimes(1);
  });

  it("opens an IMDb episode link on its series", async () => {
    const resolver = makeResolver({
      tmdb: {
        findByImdbId: vi.fn().mockResolvedValue({
          movie: null,
          series: null,
          episode: { seriesTmdbId: "95396", season: 1, episode: 3 },
        }),
      },
    });

    await expect(
      resolver.resolve("https://www.imdb.com/title/tt11650328/"),
    ).resolves.toEqual({ domain: "MEDIA", href: "/app/media/series/95396" });
  });

  it("goes through IGDB's Steam cross-reference for a store page", async () => {
    const matchSteamAppIds = vi
      .fn()
      .mockResolvedValue(new Map([["367520", "14593"]]));
    const resolver = makeResolver({ igdb: { matchSteamAppIds } });

    await expect(
      resolver.resolve("https://store.steampowered.com/app/367520/"),
    ).resolves.toEqual({ domain: "GAMES", href: "/app/games/14593" });
    expect(matchSteamAppIds).toHaveBeenCalledWith(["367520"]);
  });

  it("opens an Open Library edition on its work", async () => {
    const resolver = makeResolver({
      openLibrary: {
        workIdForEdition: vi.fn().mockResolvedValue("OL893414W"),
      },
    });

    await expect(
      resolver.resolve("https://openlibrary.org/books/OL62190138M"),
    ).resolves.toEqual({ domain: "BOOKS", href: "/app/books/OL893414W" });
  });

  it("reports an id the source no longer knows as not recognized", async () => {
    const resolver = makeResolver({
      musicBrainz: {
        releaseGroupIdForRelease: vi
          .fn()
          .mockRejectedValue(
            new AppException(
              HttpStatus.NOT_FOUND,
              ErrorCode.CatalogItemNotFound,
            ),
          ),
      },
    });

    await expect(
      resolver.resolve(
        "https://musicbrainz.org/release/0a0d4a6b-8f2f-4b3e-9d2a-9a1c2e7b5c11",
      ),
    ).resolves.toBeNull();
  });

  it("lets a provider outage through rather than calling the link unknown", async () => {
    const resolver = makeResolver({
      tmdb: {
        findByImdbId: vi
          .fn()
          .mockRejectedValue(
            new AppException(
              HttpStatus.BAD_GATEWAY,
              ErrorCode.CatalogProviderUnavailable,
            ),
          ),
      },
    });

    await expect(
      resolver.resolve("https://www.imdb.com/title/tt11280740/"),
    ).rejects.toBeInstanceOf(AppException);
  });

  it("opens an AniList link on the TMDB anime it was migrated to", async () => {
    const resolver = makeResolver({
      migrated: { type: "ANIME", externalIds: [{ externalId: "209867" }] },
    });

    await expect(
      resolver.resolve("https://anilist.co/anime/154587/Sousou-no-Frieren/"),
    ).resolves.toEqual({ domain: "MEDIA", href: "/app/media/anime/209867" });
  });

  it("no longer recognizes an AniList link nobody tracked, nor a MyAnimeList one", async () => {
    const resolver = makeResolver({});

    await expect(
      resolver.resolve("https://anilist.co/anime/154587"),
    ).resolves.toBeNull();
    await expect(
      resolver.resolve("https://myanimelist.net/anime/52991"),
    ).resolves.toBeNull();
  });

  it("opens a link to this instance, or to the hosted one, on the same page", async () => {
    const resolver = makeResolver({});

    await expect(
      resolver.resolve("https://tracker.example.org/app/games/14593"),
    ).resolves.toEqual({ domain: "GAMES", href: "/app/games/14593" });
    await expect(
      resolver.resolve("https://loomkeep.app/app/u/logan?tab=reviews"),
    ).resolves.toEqual({ domain: null, href: "/app/u/logan?tab=reviews" });
  });

  it("recognizes nothing from a site it doesn't know", async () => {
    await expect(
      makeResolver({}).resolve("https://letterboxd.com/film/the-matrix/"),
    ).resolves.toBeNull();
  });
});
