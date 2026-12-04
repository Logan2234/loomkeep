import { CatalogSource, MediaSource, MediaType } from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { MediaItemService } from "../src/media/media-item.service";
import type {
  ProviderMediaDetails,
  ProviderSeason,
} from "../src/media/providers/provider.types";
import { PrismaService } from "../src/prisma/prisma.service";
import {
  authCookies,
  createE2eApp,
  e2eUser,
  progressDrift,
  type E2eApp,
} from "./e2e-app";

function season(number: number, episodes: number[]): ProviderSeason {
  return {
    number,
    title: null,
    overview: null,
    coverUrl: null,
    airDate: null,
    voteAverage: null,
    episodes: episodes.map((n) => ({
      number: n,
      title: `Episode ${n}`,
      airDate: "2024-01-01",
      runtimeMin: 24,
      overview: null,
      stillUrl: null,
      voteAverage: null,
      voteCount: null,
      episodeType: null,
    })),
  };
}

/**
 * An episode or season TMDB withdraws: dropped on the next refresh when
 * nothing points at it, kept otherwise (audit 2026-11-17, BUG-15). Against
 * the real triggers, which keep the episode count (DET-04).
 */
describe("Episodes the source withdraws (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let stubs: E2eApp["stubs"];
  let userId: string;

  const details = (
    sourceId: string,
    seasons: ProviderSeason[],
    allSeasonsRead = true,
  ): ProviderMediaDetails => ({
    summary: {
      source: CatalogSource.TMDB,
      sourceId,
      type: MediaType.SERIES,
      title: `Withdrawn ${sourceId}`,
      year: 2024,
      coverUrl: null,
      isAdult: false,
    },
    overview: null,
    backdropUrl: null,
    genres: [],
    status: "Returning Series",
    releaseDate: "2024-01-01",
    runtimeMin: 24,
    originCountries: [],
    externalIds: [{ source: MediaSource.TMDB, externalId: sourceId }],
    seasons,
    allSeasonsRead,
  });

  async function track(
    sourceId: string,
    seasons: ProviderSeason[],
  ): Promise<string> {
    stubs.tmdb.getDetails.mockResolvedValueOnce(details(sourceId, seasons));
    const item = await app
      .get(MediaItemService)
      .upsertFromSource(CatalogSource.TMDB, sourceId, MediaType.SERIES);
    // Stale, so the next call refreshes it.
    await prisma.mediaItem.update({
      where: { id: item.id },
      data: { lastSyncedAt: new Date("2000-01-01") },
    });
    return item.id;
  }

  async function refresh(
    sourceId: string,
    seasons: ProviderSeason[],
    allSeasonsRead = true,
  ) {
    stubs.tmdb.getDetails.mockResolvedValueOnce(
      details(sourceId, seasons, allSeasonsRead),
    );
    await app
      .get(MediaItemService)
      .upsertFromSource(CatalogSource.TMDB, sourceId, MediaType.SERIES);
  }

  const episodeId = async (mediaItemId: string, s: number, e: number) =>
    (
      await prisma.episode.findFirstOrThrow({
        where: { number: e, season: { mediaItemId, number: s } },
      })
    ).id;

  const stored = async (mediaItemId: string) =>
    (
      await prisma.season.findMany({
        where: { mediaItemId },
        orderBy: { number: "asc" },
        select: {
          number: true,
          episodes: { orderBy: { number: "asc" }, select: { number: true } },
        },
      })
    ).map((s) => `${s.number}:${s.episodes.map((e) => e.number).join(",")}`);

  beforeAll(async () => {
    let http: App;
    ({ app, http, prisma, stubs } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-withdrawn"))
      .expect(201);
    const me = await request(http)
      .get("/api/users/me")
      .set("Cookie", authCookies(registered))
      .expect(200);
    userId = me.body.id;
  });

  afterAll(() => app.close());

  it("drops what nothing points at, keeps what is watched or reviewed", async () => {
    const id = await track("9901", [
      season(1, [1, 2, 3]),
      season(2, [1, 2]),
      season(3, [1]),
    ]);
    await prisma.episodeWatch.create({
      data: { userId, episodeId: await episodeId(id, 1, 2) },
    });
    const season3 = await prisma.season.findFirstOrThrow({
      where: { mediaItemId: id, number: 3 },
    });
    await prisma.review.create({
      data: { userId, targetType: "SEASON", targetId: season3.id, rating: 7 },
    });

    await refresh("9901", [season(1, [1])]);

    expect(await stored(id)).toEqual(["1:1,2", "3:1"]);
    const item = await prisma.mediaItem.findUniqueOrThrow({ where: { id } });
    expect(item.episodeCount).toBe(3);
    expect(await progressDrift(prisma)).toEqual({
      entries: 0,
      media: 0,
      watchedEntries: 0,
    });
  });

  // A season TMDB failed to send isn't a season it withdrew.
  it("keeps the seasons left out when some could not be read", async () => {
    const id = await track("9902", [season(1, [1, 2]), season(2, [1])]);

    await refresh("9902", [season(1, [1, 2])], false);

    expect(await stored(id)).toEqual(["1:1,2", "2:1"]);
  });

  it("keeps a season's episodes when the source sends it empty", async () => {
    const id = await track("9903", [season(1, [1, 2])]);

    await refresh("9903", [season(1, [])]);

    expect(await stored(id)).toEqual(["1:1,2"]);
  });
});
