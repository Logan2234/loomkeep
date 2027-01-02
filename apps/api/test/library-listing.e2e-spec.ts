import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { BookBrowseService } from "../src/books/book-browse.service";
import { GameBrowseService } from "../src/games/game-browse.service";
import { MediaBrowseService } from "../src/media/media-browse.service";
import { MusicBrowseService } from "../src/music/music-browse.service";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * How the four library lists filter, sort and page, locked against a fixed
 * library: every sort in both directions, every filter, and pages that stitch
 * back into the whole list. The services are called directly — the
 * controllers only relay the query, and hundreds of requests would trip the
 * rate limit. The snapshots were taken before the listing moved
 * its filtering and paging into Postgres — they are the behaviour to keep.
 */
describe("Library listing (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let userId: string;
  let cookies: string;

  const DAY = 86_400_000;
  const now = Date.now();
  const daysAgo = (n: number) => new Date(now - n * DAY);
  // Distinct `updatedAt`s so ties break the same way on every run.
  let tick = 0;
  const touched = () => new Date(now - 1_000 * ++tick);

  type Filters = Record<string, unknown>;
  type Lister = (
    userId: string,
    filters: Filters,
  ) => Promise<{ items: object[]; total?: number; hasMore: boolean }>;

  const titleOf = (entry: object) => {
    const e = entry as Record<string, { title: string } | undefined>;
    return (e.mediaItem ?? e.game ?? e.book ?? e.album)!.title;
  };

  /** The whole list, and a check that 2-by-2 pages stitch back into it. */
  async function listing(list: Lister, filters: Filters): Promise<string[]> {
    const all = (await list(userId, { ...filters, limit: 100 })).items.map(
      titleOf,
    );
    const paged: string[] = [];

    for (let page = 1; ; page++) {
      const res = await list(userId, { ...filters, limit: 2, page });
      paged.push(...res.items.map(titleOf));
      expect(res.total).toBe(all.length);
      if (!res.hasMore) break;
    }

    expect(paged).toEqual(all);
    return all;
  }

  async function seedMedia() {
    const show = async (
      title: string,
      opts: {
        type?: "SERIES" | "ANIME" | "MOVIE";
        episodes?: number;
        watched?: number;
        lastWatched?: Date;
        airing?: string;
        status?: "PLANNED" | "COMPLETED" | "DROPPED" | "WATCHING";
        favorite?: boolean;
        rating?: number;
        french?: string;
        added: Date;
        released?: string;
        started?: Date;
        finished?: Date;
      },
    ) => {
      const item = await prisma.mediaItem.create({
        data: {
          type: opts.type ?? "SERIES",
          canonicalSource: "TMDB",
          title,
          releaseDate: opts.released ? new Date(opts.released) : null,
          status: opts.airing ?? "Ended",
          externalIds: {
            create: {
              source: "TMDB",
              externalId: `m-${title}`,
              type: opts.type ?? "SERIES",
            },
          },
          ...(opts.french
            ? { translations: { create: { locale: "fr", title: opts.french } } }
            : {}),
        },
      });

      if (opts.episodes) {
        const season = await prisma.season.create({
          data: { mediaItemId: item.id, number: 1 },
        });
        // A special never counts towards progress.
        const specials = await prisma.season.create({
          data: { mediaItemId: item.id, number: 0 },
        });
        await prisma.episode.create({
          data: { seasonId: specials.id, number: 1 },
        });

        for (let n = 1; n <= opts.episodes; n++) {
          const episode = await prisma.episode.create({
            data: { seasonId: season.id, number: n },
          });

          if (n <= (opts.watched ?? 0)) {
            await prisma.episodeWatch.create({
              data: {
                userId,
                episodeId: episode.id,
                watchedAt: new Date(
                  (opts.lastWatched ?? daysAgo(1)).getTime() -
                    (opts.watched! - n),
                ),
              },
            });
          }
        }
      }

      await prisma.mediaEntry.create({
        data: {
          userId,
          mediaItemId: item.id,
          status: opts.status ?? "PLANNED",
          favorite: opts.favorite ?? false,
          createdAt: opts.added,
          updatedAt: touched(),
          startedAt: opts.started,
          finishedAt: opts.finished,
        },
      });

      if (opts.rating !== undefined) {
        await prisma.review.create({
          data: {
            userId,
            targetType: "MEDIA",
            targetId: item.id,
            rating: opts.rating,
          },
        });
      }
    };

    await show("Andor", {
      released: "2022-09-21",
      episodes: 12,
      watched: 5,
      lastWatched: daysAgo(2),
      airing: "Returning Series",
      favorite: true,
      rating: 9,
      french: "Andor (VF)",
      added: daysAgo(40),
      started: daysAgo(30),
    });
    await show("Dark", {
      episodes: 10,
      watched: 3,
      lastWatched: daysAgo(200),
      rating: 8,
      added: daysAgo(200),
      started: daysAgo(120),
    });
    await show("Severance", {
      episodes: 9,
      watched: 9,
      lastWatched: daysAgo(10),
      airing: "Returning Series",
      favorite: true,
      added: daysAgo(100),
      started: daysAgo(60),
    });
    await show("The Wire", {
      released: "2002-06-02",
      episodes: 13,
      watched: 13,
      lastWatched: daysAgo(300),
      rating: 10,
      french: "Sur écoute",
      added: daysAgo(400),
      started: daysAgo(350),
      finished: daysAgo(300),
    });
    await show("Frieren", {
      type: "ANIME",
      episodes: 28,
      added: daysAgo(5),
    });
    await show("Lost", {
      episodes: 20,
      watched: 4,
      status: "DROPPED",
      rating: 4,
      added: daysAgo(900),
    });
    await show("Arrival", {
      released: "2016-11-11",
      type: "MOVIE",
      status: "COMPLETED",
      rating: 9,
      favorite: true,
      added: daysAgo(50),
      finished: daysAgo(20),
    });
    await show("Dune", {
      type: "MOVIE",
      french: "Dune : première partie",
      added: daysAgo(3),
    });
    await show("saison 10", { type: "MOVIE", added: daysAgo(7) });
    await show("Saison 2", { type: "MOVIE", added: daysAgo(8) });
  }

  async function seedGames() {
    const game = async (
      title: string,
      opts: {
        status: "BACKLOG" | "PLAYING" | "COMPLETED" | "DROPPED";
        playtime?: number;
        favorite?: boolean;
        rating?: number;
        added: Date;
        released?: string;
        started?: Date;
        finished?: Date;
        played?: Date;
      },
    ) => {
      const item = await prisma.gameItem.create({
        data: {
          canonicalSource: "IGDB",
          title,
          releaseDate: opts.released ? new Date(opts.released) : null,
          externalIds: { create: { source: "IGDB", externalId: `g-${title}` } },
        },
      });
      await prisma.gameEntry.create({
        data: {
          userId,
          gameItemId: item.id,
          status: opts.status,
          favorite: opts.favorite ?? false,
          playtimeMinutes: opts.playtime ?? 0,
          ...(opts.played
            ? {
                sessions: {
                  create: { durationMinutes: 60, occurredAt: opts.played },
                },
              }
            : {}),
          createdAt: opts.added,
          updatedAt: touched(),
          startedAt: opts.started,
          finishedAt: opts.finished,
        },
      });

      if (opts.rating !== undefined) {
        await prisma.review.create({
          data: {
            userId,
            targetType: "GAME",
            targetId: item.id,
            rating: opts.rating,
          },
        });
      }
    };

    await game("Hades II", {
      released: "2025-09-25",
      status: "PLAYING",
      playtime: 1200,
      favorite: true,
      rating: 9,
      added: daysAgo(10),
      started: daysAgo(9),
    });
    await game("Balatro", {
      status: "COMPLETED",
      playtime: 3000,
      rating: 8,
      added: daysAgo(100),
      started: daysAgo(90),
      finished: daysAgo(60),
    });
    await game("Celeste", {
      released: "2018-01-25",
      status: "COMPLETED",
      playtime: 600,
      favorite: true,
      added: daysAgo(300),
      finished: daysAgo(200),
    });
    await game("Elden Ring", { status: "BACKLOG", added: daysAgo(5) });
    await game("Anthem", {
      status: "DROPPED",
      playtime: 120,
      rating: 3,
      added: daysAgo(700),
    });
    await game("Hollow Knight", {
      status: "PLAYING",
      playtime: 600,
      // Paused: nothing played for more than a month.
      played: daysAgo(45),
      added: daysAgo(20),
      started: daysAgo(15),
    });
  }

  async function seedBooks() {
    const book = async (
      title: string,
      opts: {
        status: "TO_READ" | "READING" | "READ" | "DROPPED";
        author?: string;
        pages?: number;
        currentPage?: number;
        favorite?: boolean;
        rating?: number;
        added: Date;
        released?: string;
        started?: Date;
        finished?: Date;
      },
    ) => {
      const item = await prisma.bookItem.create({
        data: {
          canonicalSource: "OPEN_LIBRARY",
          title,
          releaseDate: opts.released ? new Date(opts.released) : null,
          authors: opts.author ? [opts.author] : [],
          pageCount: opts.pages,
          externalIds: {
            create: { source: "OPEN_LIBRARY", externalId: `b-${title}` },
          },
        },
      });
      await prisma.bookEntry.create({
        data: {
          userId,
          bookItemId: item.id,
          status: opts.status,
          favorite: opts.favorite ?? false,
          currentPage: opts.currentPage ?? 0,
          createdAt: opts.added,
          updatedAt: touched(),
          startedAt: opts.started,
          finishedAt: opts.finished,
        },
      });

      if (opts.rating !== undefined) {
        await prisma.review.create({
          data: {
            userId,
            targetType: "BOOK",
            targetId: item.id,
            rating: opts.rating,
          },
        });
      }
    };

    await book("Dune", {
      released: "1965-08-01",
      status: "READING",
      author: "Frank Herbert",
      pages: 600,
      currentPage: 300,
      favorite: true,
      rating: 9,
      added: daysAgo(15),
      started: daysAgo(12),
    });
    await book("Circe", {
      released: "2018-04-10",
      status: "READ",
      author: "Madeline Miller",
      pages: 400,
      currentPage: 400,
      rating: 8,
      added: daysAgo(200),
      started: daysAgo(190),
      finished: daysAgo(150),
    });
    await book("Project Hail Mary", {
      status: "READING",
      author: "Andy Weir",
      pages: 480,
      currentPage: 48,
      added: daysAgo(30),
      started: daysAgo(25),
    });
    await book("Ulysses", {
      status: "TO_READ",
      author: "James Joyce",
      added: daysAgo(3),
    });
    await book("Dracula", {
      released: "1897-05-26",
      status: "DROPPED",
      author: "Bram Stoker",
      pages: 0,
      currentPage: 20,
      rating: 5,
      added: daysAgo(500),
    });
    await book("Éloge de l'ombre", {
      status: "READ",
      pages: 120,
      currentPage: 120,
      favorite: true,
      added: daysAgo(80),
      finished: daysAgo(70),
    });
  }

  async function seedMusic() {
    const album = async (
      title: string,
      opts: {
        status: "TO_LISTEN" | "LISTENED";
        artist?: string;
        favorite?: boolean;
        rating?: number;
        added: Date;
        released?: string;
        finished?: Date;
      },
    ) => {
      const item = await prisma.musicItem.create({
        data: {
          canonicalSource: "MUSICBRAINZ",
          title,
          artists: opts.artist ? [opts.artist] : [],
          externalIds: {
            create: { source: "MUSICBRAINZ", externalId: `a-${title}` },
          },
        },
      });
      await prisma.musicEntry.create({
        data: {
          userId,
          musicItemId: item.id,
          status: opts.status,
          favorite: opts.favorite ?? false,
          createdAt: opts.added,
          updatedAt: touched(),
          finishedAt: opts.finished,
        },
      });

      if (opts.rating !== undefined) {
        await prisma.review.create({
          data: {
            userId,
            targetType: "MUSIC",
            targetId: item.id,
            rating: opts.rating,
          },
        });
      }
    };

    await album("Kid A", {
      status: "LISTENED",
      artist: "Radiohead",
      favorite: true,
      rating: 10,
      added: daysAgo(60),
      finished: daysAgo(50),
    });
    await album("Blonde", {
      status: "TO_LISTEN",
      artist: "Frank Ocean",
      added: daysAgo(4),
    });
    await album("Discovery", {
      status: "LISTENED",
      artist: "Daft Punk",
      rating: 8,
      added: daysAgo(300),
      finished: daysAgo(10),
    });
    await album("Abbey Road", {
      status: "TO_LISTEN",
      artist: "The Beatles",
      added: daysAgo(90),
    });
    await album("Ágætis byrjun", {
      status: "LISTENED",
      favorite: true,
      added: daysAgo(20),
      finished: daysAgo(15),
    });
  }

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
    await prisma.gameItem.deleteMany();
    await prisma.bookItem.deleteMany();
    await prisma.musicItem.deleteMany();

    const user = e2eUser("e2e-library-listing");
    const registered = await request(http)
      .post("/api/auth/register")
      .send(user)
      .expect(201);
    cookies = authCookies(registered);
    const me = await prisma.user.findUniqueOrThrow({
      where: { email: user.email },
      select: { id: true },
    });
    userId = me.id;
    await seedMedia();
    await seedGames();
    await seedBooks();
    await seedMusic();
  });

  afterAll(async () => {
    await app.close();
  });

  const LISTS: {
    name: string;
    list: () => Lister;
    counts: () => (
      userId: string,
      filters: Filters,
    ) => Promise<{ status: string; count: number }[]>;
    sorts: string[];
    filters: Filters[];
  }[] = [
    {
      name: "media",
      list: () => (u, f) => app.get(MediaBrowseService).listEntries(u, f),
      counts: () => (u, f) => app.get(MediaBrowseService).countStatuses(u, f),
      sorts: [
        "recent",
        "added",
        "title",
        "rating",
        "progress",
        "finished",
        "started",
        "released",
        "status",
      ],
      filters: [
        {},
        { favorite: true },
        { q: "an" },
        { q: "%" },
        { types: ["MOVIE"] },
        { types: ["SERIES", "ANIME"] },
        { statuses: ["WATCHING"] },
        { statuses: ["DORMANT"] },
        { statuses: ["GHOST"] },
        { statuses: ["PLANNED"] },
        { statuses: ["COMPLETED", "UP_TO_DATE"] },
        { statuses: ["DROPPED"] },
        { lang: "fr" },
        { lang: "fr", q: "cou" },
      ],
    },
    {
      name: "games",
      list: () => (u, f) => app.get(GameBrowseService).listEntries(u, f),
      counts: () => (u, f) => app.get(GameBrowseService).countStatuses(u, f),
      sorts: [
        "added",
        "title",
        "rating",
        "playtime",
        "finished",
        "started",
        "released",
        "status",
      ],
      filters: [
        {},
        { favorite: true },
        { q: "ho" },
        { q: "%" },
        { statuses: ["PLAYING"] },
        { statuses: ["COMPLETED", "DROPPED"] },
        { statuses: ["PLAYING"], favorite: true },
      ],
    },
    {
      name: "books",
      list: () => (u, f) => app.get(BookBrowseService).listEntries(u, f),
      counts: () => (u, f) => app.get(BookBrowseService).countStatuses(u, f),
      sorts: [
        "added",
        "title",
        "author",
        "rating",
        "pages",
        "progress",
        "finished",
        "started",
        "released",
        "status",
      ],
      filters: [
        {},
        { favorite: true },
        { q: "d" },
        { q: "%" },
        { statuses: ["READING"] },
        { statuses: ["READ"], favorite: true },
      ],
    },
    {
      name: "music",
      list: () => (u, f) => app.get(MusicBrowseService).listEntries(u, f),
      counts: () => (u, f) => app.get(MusicBrowseService).countStatuses(u, f),
      sorts: ["added", "title", "artist", "rating", "finished", "status"],
      filters: [
        {},
        { favorite: true },
        { q: "b" },
        { q: "%" },
        { statuses: ["LISTENED"] },
      ],
    },
  ];

  for (const { name, list, counts, sorts, filters } of LISTS) {
    it(`filters, sorts both ways and pages the ${name} library consistently`, async () => {
      const lister = list();
      const results: Record<string, string[]> = {};

      for (const filter of filters) {
        results[JSON.stringify(filter)] = await listing(lister, filter);
      }

      for (const sort of [...sorts, "unknown"]) {
        for (const order of ["desc", "asc"]) {
          results[`${sort} ${order}`] = await listing(lister, { sort, order });
        }
      }

      results["title asc, favorites, fr"] = await listing(lister, {
        sort: "title",
        order: "asc",
        favorite: true,
        lang: "fr",
      });

      expect(results).toMatchSnapshot();
    });

    it(`counts each status of the ${name} library as its pill filters it`, async () => {
      const lister = list();
      const seen: Record<string, number> = {};

      for (const filter of filters) {
        const others = { ...filter, statuses: undefined };

        for (const { status, count } of await counts()(userId, others)) {
          const { total } = await lister(userId, {
            ...others,
            statuses: [status],
          });
          expect([filter, status, count]).toEqual([filter, status, total]);
          seen[status] = Math.max(seen[status] ?? 0, count);
        }
      }

      // Every status the fixtures hold was counted, not only zeros.
      expect(seen).toMatchSnapshot();
    });
  }

  describe("over HTTP", () => {
    beforeAll(() =>
      prisma.user.update({
        where: { id: userId },
        data: { enabledDomains: ["MEDIA", "GAMES", "BOOKS", "MUSIC"] },
      }),
    );

    // An unknown value reached Postgres' enum and came back as a 500.
    it.each([
      "media?type=FOO",
      "media?status=FOO",
      "games?status=FOO",
      "books?status=FOO",
      "music?status=FOO",
    ])("refuses the unknown filter of /%s", async (path) => {
      const res = await request(http)
        .get(`/api/${path}`)
        .set("Cookie", cookies);

      expect([res.status, res.body.code]).toEqual([
        400,
        "validation.invalid_param",
      ]);
    });

    it("still takes GHOST, which an older app asks for, as paused", async () => {
      const ids = async (status: string) => {
        const { body } = await request(http)
          .get(`/api/media?status=${status}`)
          .set("Cookie", cookies)
          .expect(200);
        return body.items.map((e: { id: string }) => e.id);
      };

      const paused = await ids("DORMANT");
      expect(paused).not.toEqual([]);
      expect(await ids("GHOST")).toEqual(paused);
    });

    it("takes several statuses, paused included", async () => {
      await request(http)
        .get("/api/games?status=PAUSED&status=PLAYING")
        .set("Cookie", cookies)
        .expect(200);
    });

    it("names the next episode in the reader's language, with its length", async () => {
      const next = async (lang: string) => {
        const { body } = await request(http)
          .get(`/api/media?lang=${lang}&sort=title&type=SERIES`)
          .set("Cookie", cookies)
          .expect(200);
        return body.items.find(
          (e: { mediaItem: { title: string } }) => e.mediaItem.title === "Dark",
        ).progress.nextEpisode;
      };

      await prisma.episode.update({
        where: { id: (await next("en")).episodeId },
        data: {
          title: "The Eye",
          runtimeMin: 52,
          translations: { create: { locale: "fr", title: "L'Œil" } },
        },
      });

      expect(await next("fr")).toMatchObject({
        title: "L'Œil",
        runtimeMin: 52,
      });
      expect(await next("en")).toMatchObject({ title: "The Eye" });
    });
  });
});
