import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

type Domain = "MEDIA" | "GAMES" | "BOOKS" | "MUSIC";

/**
 * Each domain dates an entry when it reaches its finished status, and keeps
 * that date afterwards: written four times, it was checked nowhere in common
 * (audit 2026-11-17, TST-01). An end-to-end case rather than one in
 * domain-parity.spec.ts: each domain reaches `finishedAt` by its own path
 * (cycles for games and books, a progress sync for films).
 */
describe("Finish date on completion, in every domain (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;
  let seeded = 0;

  const typedEarlier = new Date("2024-05-01T00:00:00.000Z");

  const DOMAINS: Record<
    Domain,
    {
      route: string;
      finished: string;
      seed: (finishedAt: Date | null) => Promise<string>;
      finishedAt: (entryId: string) => Promise<Date | null>;
    }
  > = {
    MEDIA: {
      route: "/api/media/entries",
      finished: "COMPLETED",
      seed: async (finishedAt) => {
        const item = await prisma.mediaItem.create({
          data: {
            type: "MOVIE",
            canonicalSource: "TMDB",
            title: `Finish ${++seeded}`,
            releaseDate: new Date("2020-01-01"),
            externalIds: {
              create: {
                source: "TMDB",
                externalId: `finish-${seeded}`,
                type: "MOVIE",
              },
            },
          },
        });
        const entry = await prisma.mediaEntry.create({
          data: {
            userId,
            mediaItemId: item.id,
            status: "WATCHING",
            finishedAt,
          },
        });
        return entry.id;
      },
      finishedAt: async (id) =>
        (await prisma.mediaEntry.findUniqueOrThrow({ where: { id } }))
          .finishedAt,
    },
    GAMES: {
      route: "/api/games/entries",
      finished: "COMPLETED",
      seed: async (finishedAt) => {
        const item = await prisma.gameItem.create({
          data: {
            canonicalSource: "IGDB",
            title: `Finish ${++seeded}`,
            genres: [],
            platforms: [],
            releaseDate: new Date("2020-01-01"),
          },
        });
        const entry = await prisma.gameEntry.create({
          data: {
            userId,
            gameItemId: item.id,
            status: "PLAYING",
            finishedAt,
          },
        });
        return entry.id;
      },
      finishedAt: async (id) =>
        (await prisma.gameEntry.findUniqueOrThrow({ where: { id } }))
          .finishedAt,
    },
    BOOKS: {
      route: "/api/books/entries",
      finished: "READ",
      seed: async (finishedAt) => {
        const item = await prisma.bookItem.create({
          data: {
            canonicalSource: "OPEN_LIBRARY",
            title: `Finish ${++seeded}`,
            authors: [],
          },
        });
        const entry = await prisma.bookEntry.create({
          data: {
            userId,
            bookItemId: item.id,
            status: "READING",
            finishedAt,
          },
        });
        return entry.id;
      },
      finishedAt: async (id) =>
        (await prisma.bookEntry.findUniqueOrThrow({ where: { id } }))
          .finishedAt,
    },
    MUSIC: {
      route: "/api/music/entries",
      finished: "LISTENED",
      seed: async (finishedAt) => {
        const item = await prisma.musicItem.create({
          data: {
            canonicalSource: "MUSICBRAINZ",
            title: `Finish ${++seeded}`,
            artists: [],
            genres: [],
          },
        });
        const entry = await prisma.musicEntry.create({
          data: {
            userId,
            musicItemId: item.id,
            status: "TO_LISTEN",
            finishedAt,
          },
        });
        return entry.id;
      },
      finishedAt: async (id) =>
        (await prisma.musicEntry.findUniqueOrThrow({ where: { id } }))
          .finishedAt,
    },
  };

  const patch = (url: string, body: object) =>
    request(http).patch(url).set("Cookie", cookie).send(body).expect(200);

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-finish-parity"))
      .expect(201);
    cookie = authCookies(registered);
    userId = (
      await request(http).get("/api/users/me").set("Cookie", cookie).expect(200)
    ).body.id;
    // A new account picks its domains at onboarding.
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA", "GAMES", "BOOKS", "MUSIC"] },
    });
  });

  afterAll(() => app.close());

  describe.each(Object.keys(DOMAINS) as Domain[])("%s", (domain) => {
    it("dates the entry once it reaches its finished status, then keeps the date", async () => {
      const { route, finished, seed, finishedAt } = DOMAINS[domain];
      const id = await seed(null);

      await patch(`${route}/${id}`, { status: finished });
      const dated = await finishedAt(id);
      expect(dated).toBeInstanceOf(Date);

      await patch(`${route}/${id}`, { notes: "seen again" });
      expect(await finishedAt(id)).toEqual(dated);
    });

    it("keeps a finish date the entry already had", async () => {
      const { route, finished, seed, finishedAt } = DOMAINS[domain];
      const id = await seed(typedEarlier);

      await patch(`${route}/${id}`, { status: finished });

      expect(await finishedAt(id)).toEqual(typedEarlier);
    });
  });
});
