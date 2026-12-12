import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * Loomkeep's own CSV through the real job framework: one file whose rows go
 * to different importers must come back as one plan, and its commit must
 * hand each row to the right one. The catalogue knows one anime (the suite
 * stubs TMDB only), so the media row carries the write; a game row, in a
 * domain this account keeps off, checks that a file never reaches past the
 * user's domains.
 */
const CSV = [
  "type,title,status,rating,private_note,review,list",
  "anime,Test Anime,completed,8,Rewatch soon,Better than the manga,Favourites",
  "game,Hades,completed,9,,,Favourites",
].join("\n");

describe("CSV import (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;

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
    ({ app, http, prisma } = await createE2eApp());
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
      total: 2,
      matched: 1,
      unresolved: 1,
    });
    expect(analyzed.plan.groups).toHaveLength(1);
    const [item] = analyzed.plan.groups[0].items;
    expect(analyzed.plan.groups[0].id).toBe("series");
    expect(item).toMatchObject({ searchDomain: "MEDIA", defaultStatus: null });
    expect(analyzed.plan.lists).toEqual([{ name: "Favourites", itemCount: 1 }]);

    const committed = await request(http)
      .post(`/api/import/csv/${analyzed.id}/commit`)
      .set("Cookie", cookies)
      .send({ include: [item.key] })
      .expect(201);
    const done = await settled(committed.body.id);
    expect(done.status).toBe("completed");

    const library = await request(http)
      .get("/api/media")
      .set("Cookie", cookies)
      .expect(200);
    expect(library.body.items).toHaveLength(1);
    const entry = library.body.items[0];
    // Completed, so every aired episode is watched; the third hasn't aired.
    expect(entry.progress.watchedEpisodes).toBe(2);
    expect(entry.rating).toBe(8);

    const stored = await prisma.mediaEntry.findFirstOrThrow({
      where: { user: { email: user.email } },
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
      select: { items: { select: { targetId: true } } },
    });
    expect(list.items).toEqual([{ targetId: stored.mediaItemId }]);
  });
});
