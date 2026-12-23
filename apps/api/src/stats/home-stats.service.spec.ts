import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { DomainGateService } from "../users/domain-gate.service";
import { HomeStatsService } from "./home-stats.service";

function makeService(enabled: string[], prisma: Record<string, unknown>) {
  return new HomeStatsService(
    prisma as unknown as PrismaService,
    {
      getEnabledDomains: vi.fn().mockResolvedValue(enabled),
    } as unknown as DomainGateService,
  );
}

describe("HomeStatsService.myYear", () => {
  it("counts only the enabled domains, inside the calendar year", async () => {
    const movieEntries = vi
      .fn()
      .mockResolvedValue([
        { mediaItem: { runtimeMin: 120 } },
        { mediaItem: { runtimeMin: null } },
      ]);
    const service = makeService(["MEDIA", "BOOKS"], {
      mediaEntry: { findMany: movieEntries },
      movieReplay: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { mediaEntry: { mediaItem: { runtimeMin: 100 } } },
          ]),
      },
      $queryRaw: vi.fn().mockResolvedValue([{ count: 12n, minutes: 540n }]),
      bookReading: { count: vi.fn().mockResolvedValue(3) },
      bookSession: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { pagesRead: 812 } }),
      },
    });

    await expect(service.myYear("user-1", 2026)).resolves.toEqual({
      year: 2026,
      video: { movies: 3, episodes: 12, minutes: 760 },
      books: { read: 3, pages: 812 },
    });
    expect(movieEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          finishedAt: {
            gte: new Date("2026-01-01T00:00:00Z"),
            lt: new Date("2027-01-01T00:00:00Z"),
          },
        }),
      }),
    );
  });

  it("counts finished games, session minutes and albums listened", async () => {
    const service = makeService(["GAMES", "MUSIC"], {
      gamePlaythrough: { count: vi.fn().mockResolvedValue(2) },
      gameSession: {
        aggregate: vi
          .fn()
          .mockResolvedValue({ _sum: { durationMinutes: null } }),
      },
      musicEntry: { count: vi.fn().mockResolvedValue(27) },
    });

    await expect(service.myYear("user-1", 2026)).resolves.toEqual({
      year: 2026,
      games: { finished: 2, minutes: 0 },
      music: { listened: 27 },
    });
  });
});

describe("HomeStatsService.profileFigures", () => {
  it("counts the whole library beside the year: anything finished, whatever its date", async () => {
    const albums = vi.fn().mockResolvedValue(27);
    const movieEntries = vi.fn().mockResolvedValue([]);
    const service = makeService(["MEDIA", "MUSIC"], {
      mediaEntry: { findMany: movieEntries },
      movieReplay: { findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn().mockResolvedValue([{ count: 0n, minutes: null }]),
      musicEntry: { count: albums },
    });

    const figures = await service.profileFigures("user-1", 2026);

    expect(figures.thisYear.year).toBe(2026);
    expect(figures.allTime).toEqual({
      video: { movies: 0, episodes: 0, minutes: 0 },
      music: { listened: 27 },
    });
    expect(movieEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ finishedAt: { not: null } }),
      }),
    );
    expect(albums).toHaveBeenCalledWith({
      where: { userId: "user-1", status: "LISTENED", finishedAt: undefined },
    });
  });
});
