import { CatalogSource, MediaSource, MediaType } from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { ProviderMediaDetails } from "../src/media/providers/provider.types";
import { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser, type E2eApp } from "./e2e-app";

/**
 * Loomkeep's own CSV through the real job framework: one file whose rows go
 * to different importers must come back as one plan, and its commit must
 * hand each row to the right one. The catalogue knows one anime (the suite
 * stubs TMDB only, and this spec teaches it one film), so the media rows
 * carry the writes; a game row, in a domain this account keeps off, checks
 * that a file never reaches past the user's domains.
 */
const CSV = [
  "type,title,year,status,rating,finished_at,private_note,review,list",
  "anime,Test Anime,,completed,8,,Rewatch soon,Better than the manga,Favourites",
  "game,Hades,,completed,9,,,,Favourites",
  "movie,Heat,1995,completed,9.5,2024-03-02,,,Favourites",
].join("\n");

const HEAT = {
  source: CatalogSource.TMDB,
  sourceId: "949",
  type: MediaType.MOVIE,
  title: "Heat",
  year: 1995,
  coverUrl: null,
  isAdult: false,
};

const HEAT_DETAILS: ProviderMediaDetails = {
  summary: HEAT,
  overview: null,
  backdropUrl: null,
  genres: [],
  status: "Released",
  releaseDate: "1995-12-15",
  movieReleaseDates: [],
  runtimeMin: 170,
  originCountries: [],
  externalIds: [{ source: MediaSource.TMDB, externalId: "949" }],
  seasons: [],
};

describe("CSV import (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let stubs: E2eApp["stubs"];

  const user = e2eUser("e2e-csv-import");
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
    // A film row without ids is found by a confident title and year search.
    const showSearch = stubs.tmdb.search.getMockImplementation()!;
    stubs.tmdb.search.mockImplementation(
      async (query: string, type?: MediaType) =>
        type === MediaType.MOVIE ? [HEAT] : showSearch(query, type),
    );
    const showDetails = stubs.tmdb.getDetails.getMockImplementation()!;
    stubs.tmdb.getDetails.mockImplementation(
      async (sourceId: string, type: MediaType) =>
        type === MediaType.MOVIE ? HEAT_DETAILS : showDetails(sourceId, type),
    );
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
  });

  afterAll(async () => {
    await app.close();
  });

  it("refuses an unreadable cell, naming its line and column", async () => {
    const res = await request(http)
      .post("/api/import/csv/analyze")
      .set("Cookie", cookies)
      .send({ input: "type,title,rating\nmovie,Heat,12" })
      .expect(400);

    expect(res.body).toMatchObject({
      code: "import.csv_invalid_value",
      params: { line: 2, column: "rating", value: "12" },
    });
  });

  it("plans the file's rows, then writes them with their rating, note and list", async () => {
    const started = await request(http)
      .post("/api/import/csv/analyze")
      .set("Cookie", cookies)
      .send({ input: CSV })
      .expect(201);
    const analyzed = await settled(started.body.id);

    expect(analyzed.status).toBe("completed");
    // The game's domain is off: left out, and counted as not imported.
    expect(analyzed.plan.counts).toMatchObject({
      total: 3,
      matched: 2,
      unresolved: 1,
    });
    expect(analyzed.plan.skippedLines).toBe(1);
    expect(
      analyzed.plan.groups.map((group: { id: string }) => group.id),
    ).toEqual(["movies", "series"]);
    const [film, item] = analyzed.plan.groups.map(
      (group: { items: { key: string }[] }) => group.items[0],
    );
    expect(film).toMatchObject({ searchMediaType: "MOVIE" });
    expect(item).toMatchObject({ searchDomain: "MEDIA", defaultStatus: null });
    expect(analyzed.plan.lists).toEqual([{ name: "Favourites", itemCount: 2 }]);

    const committed = await request(http)
      .post(`/api/import/csv/${analyzed.id}/commit`)
      .set("Cookie", cookies)
      .send({ include: [film.key, item.key] })
      .expect(201);
    const done = await settled(committed.body.id);
    expect(done.status).toBe("completed");

    const library = await request(http)
      .get("/api/media")
      .set("Cookie", cookies)
      .expect(200);
    expect(library.body.items).toHaveLength(2);
    const entry = library.body.items.find(
      (e: { mediaItem: { title: string } }) =>
        e.mediaItem.title === "Test Anime",
    );
    // Completed, so every aired episode is watched; the third hasn't aired.
    expect(entry.progress.watchedEpisodes).toBe(2);
    expect(entry.rating).toBe(8);

    const heat = await prisma.mediaEntry.findFirstOrThrow({
      where: {
        user: { email: user.email },
        mediaItem: { type: MediaType.MOVIE },
      },
      select: { status: true, mediaItemId: true },
    });
    expect(heat.status).toBe("COMPLETED");

    const stored = await prisma.mediaEntry.findFirstOrThrow({
      where: {
        user: { email: user.email },
        mediaItem: { type: { not: MediaType.MOVIE } },
      },
      select: { notes: true, mediaItemId: true },
    });
    expect(stored.notes).toBe("Rewatch soon");
    const review = await prisma.review.findFirstOrThrow({
      where: { targetId: stored.mediaItemId },
      select: { text: true },
    });
    expect(review.text).toBe("Better than the manga");

    const list = await prisma.list.findFirstOrThrow({
      where: { title: "Favourites", user: { email: user.email } },
      select: {
        items: { select: { targetId: true }, orderBy: { position: "asc" } },
      },
    });
    // In file order: the anime's line comes before the film's.
    expect(list.items).toEqual([
      { targetId: stored.mediaItemId },
      { targetId: heat.mediaItemId },
    ]);
  });

  // A series ticked episode by episode is stored PLANNED whatever was seen:
  // the import must compare with what the library shows.
  it("doesn't let a dropped row undo a finished series", async () => {
    const where = {
      user: { email: user.email },
      mediaItem: { type: { not: MediaType.MOVIE } },
    };
    await prisma.mediaEntry.updateMany({ where, data: { status: "PLANNED" } });
    // The episode still to air would keep it "watching".
    await prisma.episode.deleteMany({
      where: {
        airDate: { gt: new Date() },
        season: { mediaItem: { entries: { some: where } } },
      },
    });

    const started = await request(http)
      .post("/api/import/csv/analyze")
      .set("Cookie", cookies)
      .send({ input: "type,title,status\nanime,Test Anime,dropped" })
      .expect(201);
    const analyzed = await settled(started.body.id);
    const committed = await request(http)
      .post(`/api/import/csv/${analyzed.id}/commit`)
      .set("Cookie", cookies)
      .send({ include: [analyzed.plan.groups[0].items[0].key] })
      .expect(201);
    expect((await settled(committed.body.id)).status).toBe("completed");

    const { status } = await prisma.mediaEntry.findFirstOrThrow({ where });
    expect(status).not.toBe("DROPPED");
  });
});
