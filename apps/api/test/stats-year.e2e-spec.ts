// Read when the app boots: podcasts are off without their catalogue key.
process.env.PODCASTINDEX_API_KEY = "key";
process.env.PODCASTINDEX_API_SECRET = "secret";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

/** The calendar of the year, from each domain's own dated moments. */
describe("Statistics, the year day by day (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cookie: string;

  const get = (domain: string) =>
    request(app.getHttpServer())
      .get(`/api/stats/year?domain=${domain}`)
      .set("Cookie", cookie);

  /** The days with something, by how long ago. */
  const active = async (domain: string) => {
    const { body } = await get(domain).expect(200);
    expect(body).toHaveLength(365);
    return Object.fromEntries(
      (body as { date: string; count: number }[])
        .map((day, i) => [364 - i, day.count] as const)
        .filter(([, count]) => count > 0),
    );
  };

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    const externalId = "stats-year";
    await prisma.gameItem.deleteMany({
      where: { externalIds: { some: { externalId } } },
    });
    await prisma.bookItem.deleteMany({
      where: { externalIds: { some: { externalId } } },
    });
    await prisma.musicItem.deleteMany({
      where: { externalIds: { some: { externalId } } },
    });
    await prisma.podcastItem.deleteMany({
      where: { externalIds: { some: { externalId } } },
    });
    const user = e2eUser("statsyear");
    cookie = authCookies(
      await request(app.getHttpServer())
        .post("/api/auth/register")
        .send(user)
        .expect(201),
    );
    const { id: userId } = await prisma.user.update({
      where: { email: user.email },
      data: { enabledDomains: ["MEDIA", "GAMES", "BOOKS", "MUSIC"] },
    });

    const show = await prisma.mediaItem.create({
      data: {
        type: "SERIES",
        canonicalSource: "TMDB",
        title: "Show",
        seasons: {
          create: [0, 1].map((number) => ({
            number,
            episodes: { create: { number: 1 } },
          })),
        },
      },
      include: { seasons: { include: { episodes: true } } },
    });

    for (const { number, episodes } of show.seasons) {
      await prisma.episodeWatch.createMany({
        // A special, and what is older than the year, aren't counted.
        data: (number === 0 ? [1] : [1, 400]).map((ago) => ({
          userId,
          episodeId: episodes[0].id,
          watchedAt: daysAgo(ago),
        })),
      });
    }

    const film = await prisma.mediaItem.create({
      data: { type: "MOVIE", canonicalSource: "TMDB", title: "Film" },
    });
    await prisma.mediaEntry.create({
      data: {
        userId,
        mediaItemId: film.id,
        status: "COMPLETED",
        finishedAt: daysAgo(2),
        replays: { create: { finishedAt: daysAgo(1) } },
      },
    });
    const game = await prisma.gameItem.create({
      data: {
        canonicalSource: "IGDB",
        title: "Game",
        externalIds: { create: { source: "IGDB", externalId } },
      },
    });
    await prisma.gameEntry.create({
      data: {
        userId,
        gameItemId: game.id,
        sessions: { create: { durationMinutes: 30, occurredAt: daysAgo(1) } },
      },
    });
    const book = await prisma.bookItem.create({
      data: {
        canonicalSource: "OPEN_LIBRARY",
        title: "Book",
        externalIds: { create: { source: "OPEN_LIBRARY", externalId } },
      },
    });
    await prisma.bookEntry.create({
      data: {
        userId,
        bookItemId: book.id,
        sessions: {
          create: {
            durationMinutes: 30,
            pagesRead: 20,
            occurredAt: daysAgo(3),
          },
        },
      },
    });
    const album = await prisma.musicItem.create({
      data: {
        canonicalSource: "MUSICBRAINZ",
        title: "Album",
        externalIds: { create: { source: "MUSICBRAINZ", externalId } },
      },
    });
    await prisma.musicEntry.create({
      data: {
        userId,
        musicItemId: album.id,
        status: "LISTENED",
        finishedAt: daysAgo(4),
        relistens: { create: { finishedAt: daysAgo(3) } },
      },
    });
    const podcast = await prisma.podcastItem.create({
      data: {
        canonicalSource: "PODCAST_INDEX",
        title: "Podcast",
        externalIds: { create: { source: "PODCAST_INDEX", externalId } },
        episodes: {
          create: { guid: "1", title: "Episode", publishedAt: daysAgo(9) },
        },
      },
      include: { episodes: true },
    });
    await prisma.podcastListen.createMany({
      data: [daysAgo(5), null].map((listenedAt) => ({
        userId,
        episodeId: podcast.episodes[0].id,
        listenedAt,
      })),
    });
  });

  afterAll(() => app.close());

  it("counts each domain's own moments, films included", async () => {
    expect(await active("MEDIA")).toEqual({ 1: 2, 2: 1 });
    expect(await active("GAMES")).toEqual({ 1: 1 });
    expect(await active("BOOKS")).toEqual({ 3: 1 });
    expect(await active("MUSIC")).toEqual({ 3: 1, 4: 1 });
  });

  it("adds up the domains the user has on, and no other", async () => {
    expect(await active("ALL")).toEqual({ 1: 3, 2: 1, 3: 2, 4: 1 });
    await get("PODCASTS").expect(403);

    await prisma.user.update({
      where: { email: e2eUser("statsyear").email },
      data: { enabledDomains: ["GAMES", "PODCASTS"] },
    });
    expect(await active("PODCASTS")).toEqual({ 5: 1 });
    expect(await active("ALL")).toEqual({ 1: 1, 5: 1 });
  });
});
