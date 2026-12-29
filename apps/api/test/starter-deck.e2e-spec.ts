// Read at module init: XP is only credited with it.
process.env.GAMIFICATION_ENABLED = "true";
// Also read then: podcasts are off without their catalogue key.
process.env.PODCASTINDEX_API_KEY = "key";
process.env.PODCASTINDEX_API_SECRET = "secret";

import { CatalogSource, MediaType } from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { vi } from "vitest";
import {
  ANIME_SUMMARY,
  authCookies,
  createE2eApp,
  type E2eApp,
  e2eUser,
} from "./e2e-app";

/**
 * The starter deck (UX-09) fills a library in a few swipes. Like an import,
 * it earns nothing and tells nobody: twenty "seen" in thirty seconds must
 * neither grant XP nor flood friends' feeds.
 */
describe("Starter deck (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: E2eApp["prisma"];
  let stubs: E2eApp["stubs"];
  let cookie = "";
  let userId = "";

  const summary = (sourceId: string, type: MediaType) => ({
    ...ANIME_SUMMARY,
    sourceId,
    type,
    title: `Starter ${sourceId}`,
  });

  beforeAll(async () => {
    ({ app, http, prisma, stubs } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-starter-deck"))
      .expect(201);
    cookie = authCookies(registered);
    userId = (
      await request(http).get("/api/users/me").set("Cookie", cookie).expect(200)
    ).body.id;
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA"] },
    });
  });

  afterAll(() => app.close());

  const answer = (sourceId: string, answer: string, kind = "ANIME") =>
    request(http)
      .post("/api/starter/answers")
      .set("Cookie", cookie)
      .send({ kind, sourceId, answer })
      .expect(204);

  it("adds a seen series with every aired episode, and grants nothing", async () => {
    await answer("9001", "SEEN");

    const entry = await prisma.mediaEntry.findFirstOrThrow({
      where: {
        userId,
        mediaItem: { externalIds: { some: { externalId: "9001" } } },
      },
    });
    // Episodes 1 and 2 have no date (aired), episode 3 airs next month.
    expect(
      await prisma.episodeWatch.count({ where: { userId, watchedAt: null } }),
    ).toBe(2);
    expect(entry.watchedEpisodes).toBe(2);
    expect(await prisma.xpEntry.count({ where: { userId } })).toBe(0);
    expect(await prisma.activityEvent.count({ where: { userId } })).toBe(0);
  });

  it("takes an answer back with its watches", async () => {
    await request(http)
      .post("/api/starter/answers/undo")
      .set("Cookie", cookie)
      .send({ kind: "ANIME", sourceId: "9001" })
      .expect(204);

    expect(await prisma.mediaEntry.count({ where: { userId } })).toBe(0);
    expect(await prisma.episodeWatch.count({ where: { userId } })).toBe(0);
  });

  it("never deals again a work tracked or skipped", async () => {
    await answer("9002", "WANT");
    await answer("9003", "SKIP");
    const anime = [9002, 9003, 9004].map((id) =>
      summary(String(id), MediaType.ANIME),
    );
    Object.assign(stubs.tmdb, {
      mostVotedPage: vi
        .fn()
        .mockImplementation(async (kind: string, page: number) => ({
          items: kind === "anime" && page === 1 ? anime : [],
          hasMore: false,
        })),
    });

    const deck = await request(http)
      .get("/api/starter/MEDIA")
      .set("Cookie", cookie)
      .expect(200);

    expect(deck.body.cards).toEqual([
      expect.objectContaining({ kind: "ANIME", sourceId: "9004" }),
    ]);
    expect(
      await prisma.mediaEntry.findFirst({
        where: {
          userId,
          mediaItem: {
            externalIds: {
              some: { source: CatalogSource.TMDB, externalId: "9002" },
            },
          },
        },
        select: { status: true },
      }),
    ).toEqual({ status: "PLANNED" });
  });

  it("counts the lots played to the end, per domain", async () => {
    for (const expected of [1, 2]) {
      const res = await request(http)
        .post("/api/starter/MEDIA/lots")
        .set("Cookie", cookie)
        .expect(201);
      expect(res.body).toEqual({ lotsFinished: expected });
    }

    const deck = await request(http)
      .get("/api/starter/MEDIA")
      .set("Cookie", cookie)
      .expect(200);
    expect(deck.body.lotsFinished).toBe(2);
  });

  it("follows a podcast answered seen, takes it back, and keeps a skip", async () => {
    await prisma.podcastItem.deleteMany({ where: { id: "deck-show" } });
    await prisma.podcastItem.create({
      data: {
        id: "deck-show",
        canonicalSource: "PODCAST_INDEX",
        title: "Radiolab",
        externalIds: {
          create: { source: "PODCAST_INDEX", externalId: "deck-show" },
        },
      },
    });
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA", "PODCASTS"] },
    });

    await answer("deck-show", "SEEN", "PODCAST");
    expect(
      await prisma.podcastEntry.findMany({
        where: { userId },
        select: { status: true },
      }),
    ).toEqual([{ status: "LISTENING" }]);
    expect(await prisma.xpEntry.count({ where: { userId } })).toBe(0);

    await request(http)
      .post("/api/starter/answers/undo")
      .set("Cookie", cookie)
      .send({ kind: "PODCAST", sourceId: "deck-show" })
      .expect(204);
    expect(await prisma.podcastEntry.count({ where: { userId } })).toBe(0);

    await answer("deck-show", "SKIP", "PODCAST");
    expect(
      await prisma.starterSkip.count({ where: { userId, kind: "PODCAST" } }),
    ).toBe(1);
  });

  it("refuses a domain the user turned off", async () => {
    await request(http)
      .get("/api/starter/GAMES")
      .set("Cookie", cookie)
      .expect(403);
  });
});
