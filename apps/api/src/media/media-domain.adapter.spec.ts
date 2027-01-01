import { vi } from "vitest";
import { MediaDomainAdapter } from "./media-domain.adapter";

describe("MediaDomainAdapter.libraryRows", () => {
  it("names each work in its member's language, or in English without a translation", async () => {
    const entry = (title: string, translations: object[]) => ({
      status: "COMPLETED",
      watchedEpisodes: 0,
      favorite: false,
      ownershipStatus: "NONE",
      user: { locale: "fr" },
      mediaItem: {
        id: title,
        title,
        translations,
        type: "MOVIE",
        status: "Released",
        episodeCount: 0,
        coverUrl: null,
        releaseDate: null,
        canonicalSource: "TMDB",
        externalIds: [{ source: "TMDB", externalId: "1" }],
      },
    });
    const prisma = {
      episode: { findMany: vi.fn().mockResolvedValue([]) },
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([
          entry("Spirited Away", [
            { locale: "it", title: "La città incantata" },
            { locale: "fr", title: "Le Voyage de Chihiro" },
          ]),
          entry("Dune", []),
        ]),
      },
    };
    const adapter = new MediaDomainAdapter(prisma as never, {} as never);

    const rows = await adapter.libraryRows("u1");

    expect(rows.map((row) => row.title)).toEqual([
      "Le Voyage de Chihiro",
      "Dune",
    ]);
  });
});
