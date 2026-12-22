import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { authCookies, createE2eApp, type E2eApp, e2eUser } from "./e2e-app";

/**
 * A bulk action on "everything the filters match" runs in batches the app
 * chains (audit 2026-11-17, PRF-01): one request no longer walks a whole
 * library past the proxy's timeout. Games stand for the domains Postgres
 * filters; media, for the one filtered in memory.
 */
describe("Bulk actions in batches (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: E2eApp["prisma"];
  let cookie = "";
  let userId = "";

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-bulk-batches"))
      .expect(201);
    cookie = authCookies(registered);
    userId = (
      await request(http).get("/api/users/me").set("Cookie", cookie).expect(200)
    ).body.id;
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA", "GAMES"] },
    });
  });

  afterAll(() => app.close());

  async function seedGames(count: number) {
    const stamp = Date.now();

    for (let i = 0; i < count; i++) {
      const item = await prisma.gameItem.create({
        data: { canonicalSource: "IGDB", title: `Bulk game ${stamp}-${i}` },
      });
      await prisma.gameEntry.create({
        data: { userId, gameItemId: item.id },
      });
    }
  }

  async function seedMovies(count: number) {
    const stamp = Date.now();

    for (let i = 0; i < count; i++) {
      const item = await prisma.mediaItem.create({
        data: {
          type: "MOVIE",
          canonicalSource: "TMDB",
          title: `Bulk movie ${stamp}-${i}`,
        },
      });
      await prisma.mediaEntry.create({
        data: { userId, mediaItemId: item.id, status: "PLANNED" },
      });
    }
  }

  it("favorites a filtered game library 100 entries at a time", async () => {
    await seedGames(120);

    const first = await request(http)
      .post("/api/games/entries/bulk")
      .set("Cookie", cookie)
      .send({ filters: {}, favorite: true })
      .expect(200);
    expect(first.body).toMatchObject({ updated: 100, skipped: 0 });
    expect(first.body.next).toEqual(expect.any(String));

    const second = await request(http)
      .post("/api/games/entries/bulk")
      .set("Cookie", cookie)
      .send({ filters: {}, favorite: true, after: first.body.next })
      .expect(200);
    expect(second.body).toMatchObject({ updated: 20, skipped: 0, next: null });

    expect(
      await prisma.gameEntry.count({ where: { userId, favorite: false } }),
    ).toBe(0);
  });

  it("deletes a filtered media library 100 entries at a time", async () => {
    await seedMovies(120);

    const first = await request(http)
      .post("/api/media/entries/bulk-delete")
      .set("Cookie", cookie)
      .send({ filters: {} })
      .expect(200);
    expect(first.body).toMatchObject({ updated: 100 });
    expect(first.body.next).toEqual(expect.any(String));
    expect(await prisma.mediaEntry.count({ where: { userId } })).toBe(20);

    const second = await request(http)
      .post("/api/media/entries/bulk-delete")
      .set("Cookie", cookie)
      .send({ filters: {}, after: first.body.next })
      .expect(200);
    expect(second.body).toMatchObject({ updated: 20, next: null });
    expect(await prisma.mediaEntry.count({ where: { userId } })).toBe(0);
  });

  it("still takes an explicit selection in one call", async () => {
    const ids = (
      await prisma.gameEntry.findMany({
        where: { userId },
        select: { id: true },
        take: 3,
      })
    ).map((e) => e.id);

    const res = await request(http)
      .post("/api/games/entries/bulk")
      .set("Cookie", cookie)
      .send({ ids, favorite: false })
      .expect(200);
    expect(res.body).toMatchObject({ updated: 3, skipped: 0, next: null });
  });
});
