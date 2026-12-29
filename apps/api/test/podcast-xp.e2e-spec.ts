// Read when the app boots: the domain is off without its catalogue key.
process.env.PODCASTINDEX_API_KEY = "key";
process.env.PODCASTINDEX_API_SECRET = "secret";
process.env.GAMIFICATION_ENABLED = "true";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { XpService } from "../src/gamification/xp.service";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/** What listening pays, through the routes and against a real database. */
describe("Podcast XP (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;

  const post = (path: string, body: object = {}) =>
    request(app.getHttpServer())
      .post(`/api/podcasts/${path}`)
      .set("Cookie", cookie)
      .send(body);

  const listen = async (action: string, episodeIds: string[]) =>
    (await post("episodes/listens/batch", { action, episodeIds }).expect(200))
      .body;

  const setStatus = (entryId: string, status: string) =>
    request(app.getHttpServer())
      .patch(`/api/podcasts/entries/${entryId}`)
      .set("Cookie", cookie)
      .send({ status })
      .expect(200);

  /** XP still held for `reason`. */
  const xp = async (reason: string) => {
    const { _sum } = await prisma.xpEntry.aggregate({
      where: { userId, reason, revokedAt: null },
      _sum: { amount: true },
    });
    return _sum.amount ?? 0;
  };

  const achievements = async () =>
    (
      await prisma.userAchievement.findMany({
        where: { userId },
        select: { key: true },
      })
    ).map(({ key }) => key);

  let shows = 0;

  async function show(count: number, serial = false) {
    const id = `xp-show-${++shows}`;
    await prisma.podcastItem.create({
      data: {
        id,
        canonicalSource: "PODCAST_INDEX",
        title: id,
        serial,
        episodesSyncedAt: new Date(),
        externalIds: { create: { source: "PODCAST_INDEX", externalId: id } },
        entries: { create: { id: `${id}-entry`, userId, status: "LISTENING" } },
        episodes: {
          create: Array.from({ length: count }, (_, i) => ({
            id: `${id}-${i}`,
            guid: `${i}`,
            title: `Episode ${i}`,
            publishedAt: new Date(Date.UTC(2025, 0, 1 + i)),
            durationSec: 1800,
          })),
        },
      },
    });
    return {
      entryId: `${id}-entry`,
      episodes: Array.from({ length: count }, (_, i) => `${id}-${i}`),
    };
  }

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    await prisma.podcastItem.deleteMany({
      where: { id: { startsWith: "xp-show-" } },
    });
  });

  beforeEach(async () => {
    await prisma.podcastEntry.deleteMany();
    await prisma.podcastListen.deleteMany();
    await prisma.podcastItem.deleteMany();
    const user = e2eUser(`podcastxp${shows}`);
    cookie = authCookies(
      await request(app.getHttpServer())
        .post("/api/auth/register")
        .send(user)
        .expect(201),
    );
    ({ id: userId } = await prisma.user.update({
      where: { email: user.email },
      data: { enabledDomains: ["PODCASTS"] },
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  it("pays ten episodes a day at most, and nothing for a repeat", async () => {
    const { episodes } = await show(12);

    await listen("listen", episodes.slice(0, 1));
    expect(await xp("PODCAST_EPISODE_LISTENED")).toBe(10);
    await listen("relisten", episodes.slice(0, 1));
    expect(await xp("PODCAST_EPISODE_LISTENED")).toBe(10);
    await listen("listen", episodes);
    expect(await xp("PODCAST_EPISODE_LISTENED")).toBe(100);
    expect(await achievements()).toContain("first_podcast_episode");
  });

  it("takes it back with the listen, and gives it back with the undo", async () => {
    const { episodes } = await show(2);
    await listen("listen", episodes);

    const { removed } = await listen("unlisten", episodes);
    expect(await xp("PODCAST_EPISODE_LISTENED")).toBe(0);

    await post("episodes/listens/undo", { restore: removed }).expect(204);
    expect(await xp("PODCAST_EPISODE_LISTENED")).toBe(20);
  });

  it("pays no past marked at once, which still counts for achievements", async () => {
    const { episodes } = await show(100);
    await post(`episodes/${episodes[99]}/listen-through`).expect(200);

    expect(await xp("PODCAST_EPISODE_LISTENED")).toBe(0);
    expect(await achievements()).toEqual(
      expect.arrayContaining([
        "first_podcast_episode",
        "podcast_listener_bronze",
        "podcast_hours_bronze",
        "faithful_listener",
      ]),
    );
  });

  it("pays a serial show once heard to its end, until it no longer is", async () => {
    const { entryId, episodes } = await show(2, true);

    await listen("listen", episodes.slice(0, 1));
    await setStatus(entryId, "LISTENED");
    expect(await xp("PODCAST_COMPLETED")).toBe(0);

    await listen("listen", episodes.slice(1));
    expect(await xp("PODCAST_COMPLETED")).toBe(30);

    await listen("unlisten", episodes.slice(1));
    expect(await xp("PODCAST_COMPLETED")).toBe(0);
  });

  it("pays nothing for the end of a show that has none", async () => {
    const { entryId, episodes } = await show(1);
    await listen("listen", episodes);
    await setStatus(entryId, "LISTENED");

    expect(await xp("PODCAST_COMPLETED")).toBe(0);
  });

  it("takes everything back with the show, and nothing at night before", async () => {
    const { entryId, episodes } = await show(2, true);
    await listen("listen", episodes);
    await setStatus(entryId, "LISTENED");

    await app.get(XpService, { strict: false }).reconcile();
    expect(await xp("PODCAST_EPISODE_LISTENED")).toBe(20);
    expect(await xp("PODCAST_COMPLETED")).toBe(30);

    await request(app.getHttpServer())
      .delete(`/api/podcasts/entries/${entryId}`)
      .set("Cookie", cookie)
      .expect((res) => expect(res.status).toBeLessThan(300));
    expect(await xp("PODCAST_EPISODE_LISTENED")).toBe(0);
    expect(await xp("PODCAST_COMPLETED")).toBe(0);
  });
});
