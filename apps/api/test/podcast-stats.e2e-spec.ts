// Read when the app boots: the domain is off without its catalogue key.
process.env.PODCASTINDEX_API_KEY = "key";
process.env.PODCASTINDEX_API_SECRET = "secret";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

const HOUR_SEC = 3600;

/** Listens counted by the database, against a real one. */
describe("Podcast statistics (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;

  const get = async (path: string) =>
    (
      await request(app.getHttpServer())
        .get(`/api/stats/${path}`)
        .set("Cookie", cookie)
        .expect(200)
    ).body;

  /** A show followed since 2025, its episodes given by length and listens. */
  async function show(
    title: string,
    episodes: { durationSec: number | null; listens: (string | null)[] }[],
  ) {
    const item = await prisma.podcastItem.create({
      data: {
        canonicalSource: "PODCAST_INDEX",
        title,
        externalIds: {
          create: { source: "PODCAST_INDEX", externalId: `stats-${title}` },
        },
        entries: {
          create: {
            userId,
            status: "LISTENING",
            startedAt: new Date("2025-01-01T00:00:00Z"),
          },
        },
      },
    });

    for (const [index, { durationSec, listens }] of episodes.entries()) {
      await prisma.podcastEpisode.create({
        data: {
          podcastItemId: item.id,
          guid: `${title}-${index}`,
          title: `Episode ${index}`,
          publishedAt: new Date("2025-02-01T00:00:00Z"),
          durationSec,
          listens: {
            create: listens.map((at) => ({
              userId,
              listenedAt: at && new Date(at),
            })),
          },
        },
      });
    }
  }

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    await prisma.podcastItem.deleteMany({
      where: {
        externalIds: { some: { externalId: { startsWith: "stats-" } } },
      },
    });
    const user = e2eUser("podcaststats");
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

    await show("Radiolab", [
      { durationSec: HOUR_SEC, listens: ["2025-12-30T10:00:00Z"] },
      {
        durationSec: HOUR_SEC,
        listens: ["2025-12-31T23:59:00Z", "2026-01-01T00:00:00Z"],
      },
      // Listened to before anyone kept count.
      { durationSec: HOUR_SEC, listens: [null] },
      { durationSec: HOUR_SEC, listens: [] },
      { durationSec: null, listens: [] },
    ]);
    await show("Untimed", [
      { durationSec: null, listens: ["2026-01-10T10:00:00Z"] },
      { durationSec: null, listens: [] },
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  it("counts every listen, and the time of those with a length", async () => {
    expect(await get("podcasts")).toEqual({
      episodesListened: 5,
      listenDurationMin: 240,
      timedListens: 4,
      listensByMonth: [
        { month: "2025-12", count: 2 },
        { month: "2026-01", count: 2 },
      ],
      topShows: [
        { title: "Radiolab", durationMin: 240, episodes: 4 },
        { title: "Untimed", durationMin: 0, episodes: 1 },
      ],
    });
  });

  it("leaves undated listens out of a year, but not of the total", async () => {
    expect(await get("my-year?year=2026")).toEqual({
      year: 2026,
      podcasts: { episodes: 2, minutes: 60 },
    });
    const { username } = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    expect(
      (await get(`profiles/${username}/figures?year=2025`)).allTime,
    ).toEqual({ podcasts: { episodes: 5, minutes: 240 } });
  });

  it("times what waits, a missing length at the show's average", async () => {
    expect(await get("pile?domain=PODCASTS")).toEqual([
      {
        domain: "PODCASTS",
        pile: {
          unit: "MINUTES",
          amount: 120,
          entries: 2,
          counted: 1,
          estimated: true,
        },
      },
    ]);
  });

  it("remembers a show once a year ago, with its episodes that week", async () => {
    expect(await get("on-this-day?date=2026-12-30&years=1")).toEqual([
      expect.objectContaining({
        domain: "PODCASTS",
        title: "Radiolab",
        kind: "listened",
        date: "2026-01-01T00:00:00.000Z",
        count: 3,
      }),
    ]);
  });

  it("counts podcasts in the overview", async () => {
    const overview = await get("overview?domain=ALL");
    expect(overview).toMatchObject({
      total: 2,
      breakdowns: [
        {
          domain: "PODCASTS",
          total: 2,
          byStatus: [{ bucket: "IN_PROGRESS", count: 2 }],
        },
      ],
    });
  });
});
