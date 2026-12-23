import { Domain } from "@loomkeep/shared/enums";
import { describe, expect, it, vi } from "vitest";
import type { OpenLibraryProvider } from "../books/providers/open-library.provider";
import type { IgdbProvider } from "../games/providers/igdb.provider";
import { TmdbCreatorProvider } from "../media/providers/tmdb-creator.provider";
import type { MusicArtistService } from "../music/music-artist.service";
import type { DomainGateService } from "../users/domain-gate.service";
import { CreatorSearchService } from "./creator-search.service";

function setup(enabled: Domain[]) {
  const tmdb = {
    searchPeople: vi.fn().mockResolvedValue([
      {
        id: "137427",
        name: "Denis Villeneuve",
        photoUrl: null,
        role: "DIRECTING",
        knownFor: [],
        popularity: 5.7,
      },
    ]),
    searchCompanies: vi.fn().mockResolvedValue([]),
  };
  const igdb = {
    searchCompanies: vi.fn().mockResolvedValue([]),
    searchFranchises: vi.fn().mockResolvedValue([]),
  };
  const openLibrary = {
    searchAuthors: vi.fn().mockRejectedValue(new Error("down")),
  };
  const gate = { getEnabledDomains: vi.fn().mockResolvedValue(enabled) };
  const musicArtists = {
    searchArtists: vi.fn().mockResolvedValue([
      {
        id: "056e4f3e-d505-4dad-8ec1-d04f521cbb56",
        name: "Daft Punk",
        releaseGroupCount: 120,
        score: null,
        topReleaseGroup: "Discovery",
      },
    ]),
  };
  const service = new CreatorSearchService(
    tmdb as unknown as TmdbCreatorProvider,
    igdb as unknown as IgdbProvider,
    openLibrary as unknown as OpenLibraryProvider,
    gate as unknown as DomainGateService,
    musicArtists as unknown as MusicArtistService,
  );
  return { service, tmdb, igdb, openLibrary, musicArtists };
}

describe("CreatorSearchService", () => {
  it("finds artists when the viewer keeps music on, and only then (MUS-33)", async () => {
    const withMusic = setup([Domain.MUSIC]);
    const withoutMusic = setup([Domain.MEDIA]);

    const found = await withMusic.service.search("u1", "daft punk", {
      scope: "all",
    });
    await withoutMusic.service.search("u1", "daft punk", { scope: "all" });

    expect(found.items.map((hit) => [hit.source, hit.name])).toEqual([
      ["musicbrainz", "Daft Punk"],
    ]);
    expect(withoutMusic.musicArtists.searchArtists).not.toHaveBeenCalled();
  });

  it("asks only the catalogues of the viewer's enabled domains", async () => {
    const { service, tmdb, igdb, openLibrary } = setup([
      Domain.MEDIA,
      Domain.BOOKS,
    ]);

    const result = await service.search("u1", " villeneuve ", {
      scope: "all",
    });

    expect(tmdb.searchPeople).toHaveBeenCalledWith("villeneuve", undefined);
    expect(tmdb.searchCompanies).toHaveBeenCalledWith("villeneuve");
    expect(openLibrary.searchAuthors).toHaveBeenCalled();
    expect(igdb.searchCompanies).not.toHaveBeenCalled();
    expect(igdb.searchFranchises).not.toHaveBeenCalled();
    // A failed catalogue only leaves its creators out.
    expect(result.items.map((h) => h.name)).toEqual(["Denis Villeneuve"]);
  });

  it("asks no studio or franchise when searching for people", async () => {
    const { service, tmdb, igdb } = setup([Domain.MEDIA, Domain.GAMES]);

    await service.search("u1", "villeneuve", { scope: "people" });

    expect(tmdb.searchPeople).toHaveBeenCalled();
    expect(tmdb.searchCompanies).not.toHaveBeenCalled();
    expect(igdb.searchCompanies).not.toHaveBeenCalled();
  });

  it("answers the same query again from memory", async () => {
    const { service, tmdb } = setup([Domain.MEDIA]);

    await service.search("u1", "Villeneuve", { scope: "all" });
    await service.search("u2", "villeneuve", { scope: "all" });

    expect(tmdb.searchPeople).toHaveBeenCalledTimes(1);
  });
});
