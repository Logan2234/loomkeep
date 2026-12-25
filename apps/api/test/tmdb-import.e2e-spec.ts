import { CatalogSource, MediaSource, MediaType } from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { ProviderMediaDetails } from "../src/media/providers/provider.types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser, type E2eApp } from "./e2e-app";

const HEADER =
  "TMDb ID,IMDb ID,Type,Name,Release Date,Season Number,Episode Number,Rating,Your Rating,Date Rated";

const csv = (name: string, ...rows: string[]) => ({
  name,
  text: [HEADER, ...rows].join("\n"),
});

function summary(type: MediaType, sourceId: string, title: string) {
  return {
    source: CatalogSource.TMDB,
    sourceId,
    type,
    title,
    year: 2000,
    coverUrl: null,
    isAdult: false,
  };
}

function details(base: ReturnType<typeof summary>): ProviderMediaDetails {
  return {
    summary: base,
    overview: null,
    backdropUrl: null,
    genres: [],
    status: base.type === MediaType.MOVIE ? "Released" : "Ended",
    releaseDate: null,
    movieReleaseDates: [],
    runtimeMin: 50,
    originCountries: [],
    externalIds: [{ source: MediaSource.TMDB, externalId: base.sourceId }],
    seasons: [],
  };
}

/** TMDB numbers films and series apart: 1396 is one of each. */
const MOVIES: Record<string, string> = { "1396": "Mirror", "949": "Heat" };
const SERIES: Record<string, string> = { "1396": "Breaking Bad" };
const movie = (id: string) => summary(MediaType.MOVIE, id, MOVIES[id]);
const series = (id: string) => summary(MediaType.SERIES, id, SERIES[id]);

describe("TMDB import (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let stubs: E2eApp["stubs"];
  const user = e2eUser("e2e-tmdb");
  let cookies: string;

  async function settled(jobId: string) {
    for (let attempt = 0; attempt < 60; attempt++) {
      const res = await request(http)
        .get(`/api/import/${jobId}`)
        .set("Cookie", cookies)
        .expect(200);
      if (res.body.status !== "running") return res.body;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    throw new Error("Import job never settled");
  }

  beforeAll(async () => {
    ({ app, http, prisma, stubs } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(user)
      .expect(201);
    cookies = authCookies(registered);
    await request(http)
      .patch("/api/users/me")
      .set("Cookie", cookies)
      .send({ enabledDomains: ["MEDIA"] })
      .expect(200);

    stubs.tmdb.getMovieSummaryByTmdbId.mockImplementation(async (id: string) =>
      movie(id),
    );
    stubs.tmdb.getSeriesSummaryByTmdbId.mockImplementation(async (id: string) =>
      series(id),
    );
    stubs.tmdb.getDetails.mockImplementation(
      async (id: string, type: MediaType) =>
        details(type === MediaType.MOVIE ? movie(id) : series(id)),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it("writes ratings, watchlist and favorites, each title as itself", async () => {
    const started = await request(http)
      .post("/api/import/tmdb/analyze")
      .set("Cookie", cookies)
      .send({
        input: JSON.stringify([
          csv(
            "ratings.csv",
            "1396,,tv,Breaking Bad,2008-01-20,,,8.9,9.5,2026-01-02",
          ),
          csv("watchlist.csv", "949,,movie,Heat,1995-12-15,,,7.9,,2026-01-03"),
          csv("favorites.csv", "1396,,movie,Mirror,1975-03-07,,,8,,2026-01-04"),
        ]),
      })
      .expect(201);
    const analyzed = await settled(started.body.id);
    expect(analyzed.status).toBe("completed");

    const committed = await request(http)
      .post(`/api/import/tmdb/${analyzed.id}/commit`)
      .set("Cookie", cookies)
      .send({
        include: analyzed.plan.groups.flatMap(
          (group: { items: { key: string }[] }) =>
            group.items.map((item) => item.key),
        ),
      })
      .expect(201);
    expect((await settled(committed.body.id)).status).toBe("completed");

    const entries = await prisma.mediaEntry.findMany({
      where: { user: { email: user.email } },
      select: {
        status: true,
        favorite: true,
        finishedAt: true,
        createdAt: true,
        mediaItem: { select: { title: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    expect(entries).toEqual([
      {
        status: "WATCHING",
        favorite: false,
        finishedAt: null,
        createdAt: new Date("2026-01-02"),
        mediaItem: { title: "Breaking Bad" },
      },
      {
        status: "PLANNED",
        favorite: false,
        finishedAt: null,
        createdAt: new Date("2026-01-03"),
        mediaItem: { title: "Heat" },
      },
      {
        status: "COMPLETED",
        favorite: true,
        finishedAt: null,
        createdAt: new Date("2026-01-04"),
        mediaItem: { title: "Mirror" },
      },
    ]);
    const reviews = await prisma.review.findMany({
      where: { user: { email: user.email } },
      select: { rating: true },
    });
    expect(reviews).toEqual([{ rating: 9.5 }]);
  });
});
