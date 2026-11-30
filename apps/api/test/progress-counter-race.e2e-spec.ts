import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { createE2eApp, e2eUser } from "./e2e-app";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The last two episodes ticked at once: each viewing's trigger recounted
 * without the other's, and the entry kept one episode short, still "watching"
 * a finished series (audit 2026-11-17, BUG-13).
 */
describe("Progress counters under concurrent viewings (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
  });

  afterAll(() => app.close());

  it("counts two viewings of one entry committed together", async () => {
    await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-progress-race"))
      .expect(201);
    const user = await prisma.user.findFirstOrThrow({
      where: { email: e2eUser("e2e-progress-race").email },
    });
    const item = await prisma.mediaItem.create({
      data: {
        type: "SERIES",
        canonicalSource: "TMDB",
        title: "Race",
        status: "Ended",
        externalIds: {
          create: { source: "TMDB", externalId: "race-1", type: "SERIES" },
        },
      },
    });
    const season = await prisma.season.create({
      data: { mediaItemId: item.id, number: 1 },
    });
    const [first, second] = await Promise.all(
      [1, 2].map((number) =>
        prisma.episode.create({ data: { seasonId: season.id, number } }),
      ),
    );
    const entry = await prisma.mediaEntry.create({
      data: { userId: user.id, mediaItemId: item.id, status: "WATCHING" },
    });

    // The first viewing's transaction stays open while the second's trigger
    // runs, then commits: the order a double tap on two episodes can take.
    let firstInserted!: () => void;
    const inserted = new Promise<void>((resolve) => (firstInserted = resolve));
    const slow = prisma.$transaction(
      async (tx) => {
        await tx.episodeWatch.create({
          data: { userId: user.id, episodeId: first.id },
        });
        firstInserted();
        await sleep(500);
      },
      { timeout: 5_000 },
    );
    await inserted;
    const fast = prisma.episodeWatch.create({
      data: { userId: user.id, episodeId: second.id },
    });
    await Promise.all([slow, fast]);

    const counted = await prisma.mediaEntry.findUniqueOrThrow({
      where: { id: entry.id },
      select: { watchedEpisodes: true },
    });
    expect(counted.watchedEpisodes).toBe(2);
  });
});
