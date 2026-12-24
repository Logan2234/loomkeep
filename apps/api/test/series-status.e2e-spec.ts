import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { MediaDomainAdapter } from "../src/media/media-domain.adapter";
import type { PrismaService } from "../src/prisma/prisma.service";
import { StatsService } from "../src/stats/stats.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * A series' stored status stays PLANNED however many episodes were ticked:
 * what reads the whole library must show the status the library shows.
 */
describe("Series status outside the library (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let userId: string;

  async function seedSeries(
    title: string,
    watched: number,
    status: "PLANNED" | "DROPPED" = "PLANNED",
  ) {
    const item = await prisma.mediaItem.create({
      data: {
        type: "SERIES",
        canonicalSource: "TMDB",
        title,
        status: "Ended",
        externalIds: {
          create: { source: "TMDB", externalId: `st-${title}`, type: "SERIES" },
        },
      },
    });
    const season = await prisma.season.create({
      data: { mediaItemId: item.id, number: 1 },
    });
    await prisma.mediaEntry.create({
      data: { userId, mediaItemId: item.id, status },
    });

    for (let number = 1; number <= 2; number++) {
      const episode = await prisma.episode.create({
        data: { seasonId: season.id, number, airDate: new Date("2024-01-01") },
      });
      if (number <= watched)
        await prisma.episodeWatch.create({
          data: { userId, episodeId: episode.id, watchedAt: new Date() },
        });
    }
  }

  beforeAll(async () => {
    let http: App;
    ({ app, http, prisma } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-series-status"))
      .expect(201);
    userId = (
      await request(http)
        .get("/api/users/me")
        .set("Cookie", authCookies(registered))
        .expect(200)
    ).body.id;
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA"] },
    });
    await seedSeries("Seen", 2);
    await seedSeries("Started", 1);
    await seedSeries("Left", 1, "DROPPED");
    await seedSeries("Waiting", 0);
  });

  afterAll(() => app.close());

  it("counts each series under its own status in the statistics", async () => {
    const overview = await app
      .get(StatsService)
      .getOverview(userId, "ALL", false);

    const media = overview.breakdowns.find((b) => b.domain === "MEDIA");

    expect(
      Object.fromEntries(media!.byStatus.map((s) => [s.bucket, s.count])),
    ).toMatchObject({ DONE: 1, IN_PROGRESS: 1, DROPPED: 1, PLANNED: 1 });
  });

  it("exports it, in JSON and in CSV", async () => {
    const adapter = app.get(MediaDomainAdapter, { strict: false });
    const { library } = await adapter.exportEntries(userId);
    const csv = await adapter.exportCsv(userId);

    expect(
      Object.fromEntries(library.map((e) => [e.media.title, e.status])),
    ).toEqual({
      Seen: "COMPLETED",
      Started: "WATCHING",
      Left: "DROPPED",
      Waiting: "PLANNED",
    });
    expect(csv).toContain("Seen,SERIES,COMPLETED");
    expect(csv).toContain("Started,SERIES,WATCHING");
  });
});
