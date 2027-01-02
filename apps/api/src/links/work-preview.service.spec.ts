import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import { WorkPreviewService } from "./work-preview.service";

const movie = {
  title: "Dune",
  overview: "A desert planet.",
  coverUrl: "https://img/poster.jpg",
  backdropUrl: "https://img/backdrop.jpg",
  releaseDate: new Date("2021-09-15T00:00:00Z"),
  isAdult: false,
};

function makeService(mediaItem: object | null = movie) {
  const prisma = {
    mediaExternalId: {
      findFirst: vi.fn().mockResolvedValue(mediaItem && { mediaItem }),
    },
    musicExternalId: {
      findUnique: vi.fn().mockResolvedValue({
        musicItem: {
          title: "Discovery",
          artists: ["Daft Punk"],
          coverUrl: "https://img/discovery.jpg",
          releaseDate: null,
        },
      }),
    },
  };
  return {
    prisma,
    service: new WorkPreviewService(prisma as unknown as PrismaService),
  };
}

describe("WorkPreviewService.find", () => {
  it("shows a cached film with its backdrop", async () => {
    const { service } = makeService();

    await expect(service.find("/app/media/movie/438631")).resolves.toEqual({
      title: "Dune",
      year: 2021,
      description: "A desert planet.",
      imageUrl: "https://img/backdrop.jpg",
      wideImage: true,
    });
  });

  it("falls back to the cover and to who made the work", async () => {
    const { service } = makeService();

    await expect(service.find("/app/music/abc")).resolves.toMatchObject({
      description: "Daft Punk",
      imageUrl: "https://img/discovery.jpg",
      wideImage: false,
    });
  });

  it("finds an anime stored as a series", async () => {
    const { service, prisma } = makeService();

    await service.find("/app/media/anime/1429");

    expect(prisma.mediaExternalId.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: { in: ["SERIES", "ANIME"] },
        }),
      }),
    );
  });

  it("says nothing of an adult work", async () => {
    const { service } = makeService({ ...movie, isAdult: true });

    await expect(service.find("/app/media/movie/1")).resolves.toBeNull();
  });

  it("says nothing of a work nobody references, or of another page", async () => {
    const { service } = makeService(null);

    await expect(service.find("/app/media/movie/1")).resolves.toBeNull();
    await expect(service.find("/app/u/someone")).resolves.toBeNull();
  });
});
