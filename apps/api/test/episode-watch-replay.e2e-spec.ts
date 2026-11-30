// Read at module init: no XP is ever credited without it.
process.env.GAMIFICATION_ENABLED = "true";

import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * A double tap, or a retry after a lost response, logged the episode twice:
 * a second viewing, a rewatch counted and its XP credited twice (audit
 * 2026-11-17, BUG-11).
 */
describe("Episode watch replay (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;
  let seeded = 0;

  const post = (url: string) => request(http).post(url).set("Cookie", cookie);

  async function seedEpisode(): Promise<string> {
    seeded++;
    const item = await prisma.mediaItem.create({
      data: {
        type: "SERIES",
        canonicalSource: "TMDB",
        title: `Replay ${seeded}`,
        status: "Returning Series",
        externalIds: {
          create: {
            source: "TMDB",
            externalId: `replay-${seeded}`,
            type: "SERIES",
          },
        },
      },
    });
    const season = await prisma.season.create({
      data: { mediaItemId: item.id, number: 1 },
    });
    // A second episode keeps the season unfinished: only the viewing counts.
    const [episode] = await Promise.all(
      [1, 2].map((number) =>
        prisma.episode.create({
          data: {
            seasonId: season.id,
            number,
            airDate: new Date("2024-01-01"),
          },
        }),
      ),
    );
    await prisma.mediaEntry.create({
      data: { userId, mediaItemId: item.id, status: "WATCHING" },
    });
    return episode.id;
  }

  const viewings = (episodeId: string) =>
    prisma.episodeWatch.count({ where: { userId, episodeId } });

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-watch-replay"))
      .expect(201);
    cookie = authCookies(registered);
    userId = (
      await request(http).get("/api/users/me").set("Cookie", cookie).expect(200)
    ).body.id;
    // A new account picks its domains at onboarding.
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA"] },
    });
  });

  afterAll(() => app.close());

  it("logs two simultaneous taps as one viewing, credited once", async () => {
    const episodeId = await seedEpisode();

    const [first, second] = await Promise.all([
      post(`/api/media/episodes/${episodeId}/watches`).send({}).expect(201),
      post(`/api/media/episodes/${episodeId}/watches`).send({}).expect(201),
    ]);

    expect(second.body.id).toBe(first.body.id);
    expect(await viewings(episodeId)).toBe(1);
    expect(
      await prisma.xpEntry.count({
        where: { userId, reason: "EPISODE_WATCHED", revokedAt: null },
      }),
    ).toBe(1);
  });

  it("logs a retry of the same dated viewing once", async () => {
    const episodeId = await seedEpisode();
    const watchedAt = "2025-06-01T21:00:00.000Z";

    await post(`/api/media/episodes/${episodeId}/watches`)
      .send({ watchedAt })
      .expect(201);
    await post(`/api/media/episodes/${episodeId}/watches`)
      .send({ watchedAt })
      .expect(201);

    expect(await viewings(episodeId)).toBe(1);
  });

  it("still logs a rewatch of another day", async () => {
    const episodeId = await seedEpisode();

    await post(`/api/media/episodes/${episodeId}/watches`)
      .send({ watchedAt: "2025-06-01T21:00:00.000Z" })
      .expect(201);
    await post(`/api/media/episodes/${episodeId}/watches`).send({}).expect(201);

    expect(await viewings(episodeId)).toBe(2);
  });
});
