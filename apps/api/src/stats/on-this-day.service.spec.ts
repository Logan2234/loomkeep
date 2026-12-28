import { vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service";
import type { DomainGateService } from "../users/domain-gate.service";
import { OnThisDayService } from "./on-this-day.service";

function makeService(enabled: string[], prisma: Record<string, unknown>) {
  return new OnThisDayService(
    prisma as unknown as PrismaService,
    {
      getEnabledDomains: vi.fn().mockResolvedValue(enabled),
    } as unknown as DomainGateService,
  );
}

describe("OnThisDayService.onThisDay", () => {
  const show = (id: string, title: string) => ({
    id,
    title,
    translations: [{ locale: "it", title: `${title} (it)` }],
    coverUrl: null,
    type: "SERIES",
    canonicalSource: "TMDB",
    externalIds: [{ source: "TMDB", externalId: id }],
  });
  const watch = (item: ReturnType<typeof show>, at: string, locale = "en") => ({
    watchedAt: new Date(at),
    user: { locale },
    episode: { season: { mediaItem: item } },
  });

  it("shows each series once, with the episodes watched that week", async () => {
    const severance = show("95396", "Severance");
    const service = makeService(["MEDIA"], {
      episodeWatch: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            watch(severance, "2025-09-24T20:00:00Z"),
            watch(severance, "2025-09-25T21:00:00Z"),
          ]),
      },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
    });

    const entries = await service.onThisDay("user-1", "2026-09-25");

    expect(entries).toEqual([
      {
        domain: "MEDIA",
        title: "Severance",
        imageUrl: null,
        href: "/app/media/series/95396",
        kind: "watched",
        date: "2025-09-25T21:00:00.000Z",
        count: 2,
      },
    ]);
  });

  it("names a series and a film in the member's language", async () => {
    const film = { ...show("438631", "Dune"), type: "MOVIE" };
    const service = makeService(["MEDIA"], {
      episodeWatch: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            watch(show("95396", "Severance"), "2025-09-24T20:00:00Z", "it"),
          ]),
      },
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            finishedAt: new Date("2025-09-26T20:00:00Z"),
            replays: [],
            user: { locale: "it" },
            mediaItem: film,
          },
        ]),
      },
    });

    const entries = await service.onThisDay("user-1", "2026-09-25");

    expect(entries.map((entry) => entry.title).sort()).toEqual([
      "Dune (it)",
      "Severance (it)",
    ]);
  });

  it("goes back as many years as asked, the latest first", async () => {
    const findMany = vi.fn(
      ({ where }: { where: { watchedAt: { gte: Date } } }) => {
        const year = where.watchedAt.gte.getUTCFullYear();
        return Promise.resolve(
          year === 2024
            ? []
            : [
                watch(
                  show(String(year), `Show ${year}`),
                  `${year}-09-25T20:00:00Z`,
                ),
              ],
        );
      },
    );
    const service = makeService(["MEDIA"], {
      episodeWatch: { findMany },
      mediaEntry: { findMany: vi.fn().mockResolvedValue([]) },
    });

    const entries = await service.onThisDay("user-1", "2026-09-25", 3);

    expect(entries.map((entry) => entry.title)).toEqual([
      "Show 2025",
      "Show 2023",
    ]);
  });

  it("shows a book finished that week as finished, not started", async () => {
    const service = makeService(["BOOKS"], {
      bookEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            startedAt: new Date("2025-09-23T08:00:00Z"),
            finishedAt: new Date("2025-09-26T08:00:00Z"),
            readings: [],
            bookItem: {
              title: "Dune",
              coverUrl: null,
              canonicalSource: "OPEN_LIBRARY",
              externalIds: [{ source: "OPEN_LIBRARY", externalId: "OL1W" }],
            },
          },
        ]),
      },
    });

    const [entry] = await service.onThisDay("user-1", "2026-09-25");

    expect(entry).toMatchObject({
      kind: "finished",
      href: "/app/books/OL1W",
    });
  });
});
