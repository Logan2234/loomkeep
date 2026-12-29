import { vi } from "vitest";
import { HomeScreenWidgetsService } from "./home-screen-widgets.service";

describe("HomeScreenWidgetsService · latest additions", () => {
  it("names a film in the phone's language", async () => {
    const prisma = {
      mediaEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            createdAt: new Date("2026-12-28T10:00:00Z"),
            mediaItem: {
              title: "Spirited Away",
              translations: [{ locale: "fr", title: "Le Voyage de Chihiro" }],
              type: "MOVIE",
              coverUrl: null,
              canonicalSource: "TMDB",
              externalIds: [{ source: "TMDB", externalId: "129" }],
            },
          },
        ]),
      },
    };
    const service = new HomeScreenWidgetsService(
      prisma as never,
      {} as never,
      {} as never,
      { getEnabledDomains: vi.fn().mockResolvedValue(["MEDIA"]) } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const feed = await service.feed("u1", new Set(["added"] as const), "fr");

    expect(feed.added.map((work) => work.title)).toEqual([
      "Le Voyage de Chihiro",
    ]);
  });
});
