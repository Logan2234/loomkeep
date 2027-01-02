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
      topGenres: [],
      topAuthors: [],
      // Three episodes only have all their listens dated.
      releaseListening: null,
      pausedCount: 0,
      forgottenCount: 2,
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

  it("ranks genres and studios, and tells how soon and since when one listens", async () => {
    const DAY = 86_400_000;
    const ago = (days: number) => new Date(Date.now() - days * DAY);
    await prisma.user.update({
      where: { id: userId },
      data: { timezone: "Asia/Tokyo" },
    });
    await prisma.podcastItem.create({
      data: {
        canonicalSource: "PODCAST_INDEX",
        title: "Fresh",
        author: "WNYC",
        genres: ["Society", "Culture", "Personal"],
        externalIds: {
          create: { source: "PODCAST_INDEX", externalId: "stats-fresh" },
        },
        entries: {
          create: { userId, status: "LISTENING", startedAt: ago(100) },
        },
        episodes: {
          create: [
            // Heard one, two, three, ten and twenty days after its release.
            ...[1, 2, 3, 10, 20].map((delay, i) => ({
              guid: `${delay}`,
              title: `After ${delay}`,
              publishedAt: ago(90 - i),
              durationSec: HOUR_SEC,
              listens: { create: { userId, listenedAt: ago(90 - i - delay) } },
            })),
            // From before the show was followed, a trailer, and one waiting.
            {
              guid: "old",
              title: "Old",
              publishedAt: ago(400),
              durationSec: HOUR_SEC,
              listens: { create: { userId, listenedAt: ago(80) } },
            },
            {
              guid: "trailer",
              title: "Trailer",
              type: "TRAILER" as const,
              publishedAt: ago(90),
              listens: { create: { userId, listenedAt: ago(80) } },
            },
            { guid: "new", title: "New", publishedAt: ago(1) },
          ],
        },
      },
    });

    const stats = await get("podcasts");
    expect(stats.topGenres).toEqual([
      { label: "Society & Culture", durationMin: 360, episodes: 7 },
    ]);
    expect(stats.topAuthors).toEqual([
      { label: "WNYC", durationMin: 360, episodes: 7 },
    ]);
    // With the three episodes above, heard months later: half within 15 days.
    expect(stats.releaseListening.medianHours).toBeCloseTo(15 * 24, 1);
    expect(stats.releaseListening.withinWeekShare).toBe(3 / 8);
    expect(stats).toMatchObject({ pausedCount: 1, forgottenCount: 2 });

    expect(await get("podcasts/shows?kind=PAUSED")).toEqual([
      expect.objectContaining({
        domain: "PODCASTS",
        title: "Fresh",
        href: "/app/podcasts/stats-fresh",
      }),
    ]);
    expect(
      (await get("podcasts/shows?kind=FORGOTTEN")).map(
        (show: { title: string }) => show.title,
      ),
    ).toEqual(["Radiolab", "Untimed"]);

    // 23:59 in UTC is 8:59 the next day in Tokyo.
    const { byHour } = await get("podcasts/temporal");
    expect(byHour[8].count).toBeGreaterThanOrEqual(1);
  });
});
