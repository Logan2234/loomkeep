// Read when the app boots: the domain is off without its catalogue key.
process.env.PODCASTINDEX_API_KEY = "key";
process.env.PODCASTINDEX_API_SECRET = "secret";
import { INestApplication } from "@nestjs/common";
import sharp from "sharp";
import request from "supertest";
import { App } from "supertest/types";
import type { MockInstance } from "vitest";
import { ReleaseScanService } from "../src/notifications/release-scan.service";
import { PodcastItemService } from "../src/podcasts/podcast-item.service";
import { PodcastIndexProvider } from "../src/podcasts/providers/podcast-index.provider";
import type { ProviderPodcastEpisode } from "../src/podcasts/providers/podcast-provider.types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

vi.mock("../src/common/public-download.util", () => ({
  downloadPublicFile: vi.fn(async (url: string) => {
    if (!url.includes("radiolab")) throw new Error("Answered 404");
    return sharp({
      create: { width: 3, height: 3, channels: 3, background: "#123456" },
    })
      .png()
      .toBuffer();
  }),
}));

const GUID = "9b024349-ccf0-5f69-a609-6b82873eab3c";
const SUMMARY = {
  source: "PODCAST_INDEX" as const,
  sourceId: GUID,
  title: "Radiolab",
  author: "WNYC Studios",
  coverUrl: "https://example.org/radiolab.jpg",
};
const HOUR = 3_600_000;
/** The newest first, as the source gives them: 1,000 of them, its limit. */
const EPISODES: ProviderPodcastEpisode[] = Array.from(
  { length: 1000 },
  (_, i) => ({
    guid: `ep-${1000 - i}`,
    title: `Episode ${1000 - i}`,
    type: "FULL",
    publishedAt: new Date(Date.now() - (i + 1) * 24 * HOUR),
    durationSec: 1800,
    season: null,
    number: 1000 - i,
    overview: null,
    url: null,
  }),
);
const PATH = `/api/podcasts/podcast_index/${GUID}`;

/** A podcast from its search to its removal, against a real database. */
describe("Podcasts (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;
  let entryId: string;
  let getEpisodes: MockInstance<PodcastIndexProvider["getEpisodes"]>;

  const get = (path: string) =>
    request(http).get(path).set("Cookie", cookie).expect(200);

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    http = app.getHttpServer();
    // Another run's show would already be in the catalogue cache.
    await prisma.podcastItem.deleteMany();
    const provider = app.get(PodcastIndexProvider, { strict: false });
    vi.spyOn(provider, "search").mockResolvedValue([SUMMARY]);
    vi.spyOn(provider, "getDetails").mockResolvedValue({
      summary: SUMMARY,
      externalIds: [{ source: "PODCAST_INDEX", externalId: GUID }],
      overview: "Curiosity on bended knee.",
      genres: ["Science"],
      language: "en",
      siteUrl: "https://radiolab.org/",
      latestEpisodeAt: "2026-12-18T15:00:00.000Z",
      serial: false,
    });
    getEpisodes = vi.spyOn(provider, "getEpisodes");
    getEpisodes.mockResolvedValue({ episodes: EPISODES, complete: false });
    const user = e2eUser("podcasts");
    cookie = authCookies(
      await request(http).post("/api/auth/register").send(user).expect(201),
    );
    ({ id: userId } = await prisma.user.findFirstOrThrow({
      where: { email: user.email },
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  it("is closed to an account that hasn't turned the domain on", async () => {
    await request(http)
      .get("/api/podcasts/search?q=radiolab")
      .set("Cookie", cookie)
      .expect(403);

    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA", "PODCASTS"] },
    });
  });

  it("previews a searched show without storing it", async () => {
    const search = await get("/api/podcasts/search?q=radiolab");
    expect(search.body.results).toEqual([
      { ...SUMMARY, coverUrl: expect.stringContaining("/podcast-covers?t=") },
    ]);

    const page = await get(PATH);
    const episodes = await get(`${PATH}/episodes`);
    expect(episodes.body).toMatchObject({ hasMore: false });
    const progress = await get(`${PATH}/progress`);
    expect(progress.body).toMatchObject({ next: null, waitingMin: null });
    expect(progress.body.wave.at(-1).title).toBe("Episode 1000");
    expect(getEpisodes).toHaveBeenCalledWith(GUID, { max: 20 });
    expect(await prisma.podcastEpisode.count()).toBe(0);
    getEpisodes.mockClear();
    expect(page.body).toMatchObject({
      title: "Radiolab",
      overview: "Curiosity on bended knee.",
      commentTargetId: null,
      entry: null,
    });
    expect(
      await prisma.podcastExternalId.count({ where: { externalId: GUID } }),
    ).toBe(0);
  });

  it("adds it, rates it and dates its first listen", async () => {
    const added = await request(http)
      .put("/api/podcasts")
      .set("Cookie", cookie)
      .send({ source: "PODCAST_INDEX", sourceId: GUID })
      .expect(200);
    entryId = added.body.id;
    expect(added.body).toMatchObject({ status: "TO_LISTEN", startedAt: null });

    const updated = await request(http)
      .patch(`/api/podcasts/entries/${entryId}`)
      .set("Cookie", cookie)
      .send({ status: "LISTENING", rating: 8.5, favorite: true })
      .expect(200);
    expect(updated.body).toMatchObject({
      status: "LISTENING",
      rating: 8.5,
      favorite: true,
      startedAt: expect.any(String),
      finishedAt: null,
    });
  });

  it.each([
    "waiting",
    "waitingTime",
    "activity",
    "added",
    "title",
    "author",
    "rating",
    "latest",
    "status",
  ])("lists it sorted by %s", async (sort) => {
    const list = await get(`/api/podcasts?sort=${sort}&status=LISTENING`);
    expect(list.body).toMatchObject({ total: 1, items: [{ id: entryId }] });
  });

  it("finds it in the search across domains, with its status", async () => {
    const found = await get("/api/search/works?q=radiolab");
    expect(found.body.items[0]).toMatchObject({
      kind: "PODCAST",
      href: `/app/podcasts/${GUID}`,
      by: "WNYC Studios",
      status: "LISTENING",
    });
  });

  it("shows its cover from here, never from its feed", async () => {
    const pages = await Promise.all(
      [
        PATH,
        "/api/podcasts",
        `/api/podcasts/entries/${entryId}`,
        "/api/podcasts/search?q=radiolab",
        "/api/search/works?q=radiolab",
        "/api/search/works/recent",
      ].map(async (path) => JSON.stringify((await get(path)).body)),
    );

    for (const page of pages) {
      expect(page).toContain("/podcast-covers?t=");
      expect(page).not.toContain("example.org/radiolab.jpg");
    }

    const { coverUrl } = (await get(PATH)).body;
    // As an <img> would, without a session.
    const cover = await request(http)
      .get(`/api/podcast-covers${new URL(coverUrl).search}`)
      .expect(200);
    expect(cover.headers).toMatchObject({
      "content-type": "image/jpeg",
      "cache-control": "public, max-age=2592000, immutable",
      "cross-origin-resource-policy": "cross-origin",
    });

    await request(http).get("/api/podcast-covers?t=forged.token").expect(404);
    await request(http).get("/api/podcast-covers").expect(404);
  });

  it("counts no episode of a show that has none, rather than not knowing", async () => {
    await prisma.podcastItem.create({
      data: {
        canonicalSource: "PODCAST_INDEX",
        title: "Empty",
        episodesSyncedAt: new Date(),
        externalIds: {
          create: { source: "PODCAST_INDEX", externalId: "empty" },
        },
      },
    });

    const { body } = await get("/api/podcasts/podcast_index/empty/progress");
    expect(body).toMatchObject({ wave: [], total: 0, hasEarlier: false });
  });

  describe("episodes", () => {
    const LIST = `${PATH}/episodes`;
    const progress = async () => (await get(`${PATH}/progress`)).body;
    const post = (path: string, body: object = {}) =>
      request(http)
        .post(`/api/podcasts${path}`)
        .set("Cookie", cookie)
        .send(body);
    const idOf = async (title: string) =>
      (
        await prisma.podcastEpisode.findFirstOrThrow({
          where: { title, podcastItem: { title: "Radiolab" } },
        })
      ).id;
    const toListen = async () =>
      (await get(`/api/podcasts/entries/${entryId}`)).body.episodesToListen;

    it("reads them at the first visit, a page at a time", async () => {
      const first = await get(LIST);
      expect(first.body).toMatchObject({
        total: 1000,
        hasMore: true,
        hasOlderEpisodes: true,
      });
      expect(first.body.items[0].title).toBe("Episode 1000");

      const second = await get(`${LIST}?page=2&order=asc`);
      expect(second.body.items[0].number).toBe(first.body.items.length + 1);
      expect(getEpisodes).toHaveBeenCalledOnce();
    });

    it("counts as late only what came out since the show was started", async () => {
      expect(await toListen()).toBe(0);

      const item = await prisma.podcastItem.findFirstOrThrow({
        where: { title: "Radiolab" },
      });
      await prisma.podcastEntry.update({
        where: { id: entryId },
        data: { startedAt: new Date(Date.now() - 3.5 * 24 * HOUR) },
      });
      await prisma.podcastEpisode.create({
        data: {
          podcastItemId: item.id,
          guid: "trailer",
          title: "Trailer",
          type: "TRAILER",
          publishedAt: new Date(Date.now() - HOUR),
        },
      });
      expect(await toListen()).toBe(3);
      expect((await get("/api/podcasts")).body.items[0].episodesToListen).toBe(
        3,
      );
    });

    it("draws the newest episodes as a wave, and times what waits", async () => {
      const { wave, ...rest } = await progress();
      expect(wave).toHaveLength(100);
      expect(wave.at(-1)).toMatchObject({
        title: "Episode 1000",
        heard: false,
        waiting: true,
      });
      // Out before the show was started: no lateness, and no trailer either.
      expect(
        wave.filter((episode: { waiting: boolean }) => episode.waiting),
      ).toHaveLength(3);
      expect(rest).toMatchObject({
        hasEarlier: true,
        total: null,
        next: { title: "Episode 1000" },
        episodesToListen: 3,
        waitingMin: 90,
        waitingEstimated: false,
        heard: 0,
        listenedMin: 0,
        favorites: 0,
      });
    });

    it("lists it among the shows to listen to, and tells of its new episodes", async () => {
      expect((await get("/api/podcasts/to-listen")).body).toEqual([
        expect.objectContaining({
          id: entryId,
          episodesToListen: 3,
          latestEpisodeTitle: "Episode 1000",
          latestEpisodeDurationSec: 1800,
        }),
      ]);

      const updated = await request(http)
        .patch(`/api/podcasts/entries/${entryId}`)
        .set("Cookie", cookie)
        .send({ episodeAlertsEnabled: true })
        .expect(200);
      expect(updated.body.episodeAlertsEnabled).toBe(true);

      const scans = app.get(ReleaseScanService, { strict: false });
      // Nothing came out since the bell was turned on.
      expect(await scans.scan(userId)).toBe(0);
      await prisma.podcastEntry.update({
        where: { id: entryId },
        data: { episodeAlertsAt: new Date(Date.now() - 2.5 * 24 * HOUR) },
      });
      expect(await scans.scan(userId)).toBe(2);
      expect(await scans.scan(userId)).toBe(0);
    });

    it("marks an episode once, however fast it is tapped twice", async () => {
      const body = {
        action: "listen",
        episodeIds: [await idOf("Episode 1000")],
      };
      const [a, b] = await Promise.all([
        post("/episodes/listens/batch", body),
        post("/episodes/listens/batch", body),
      ]);
      expect(a.body.createdIds.length + b.body.createdIds.length).toBe(1);
      expect(await toListen()).toBe(2);
      expect((await progress()).next.title).toBe("Episode 999");

      const again = await post("/episodes/listens/batch", {
        ...body,
        action: "relisten",
      }).expect(200);
      expect(again.body.createdIds).toHaveLength(1);
      // The repeat adds its time, not an episode.
      expect(await progress()).toMatchObject({ heard: 1, listenedMin: 60 });
      const episode = (await get(LIST)).body.items.find(
        (e: { title: string }) => e.title === "Episode 1000",
      );
      expect(episode).toMatchObject({
        listenCount: 2,
        lastListenedAt: expect.any(String),
      });
    });

    it("marks a whole past undated, and takes it back", async () => {
      const through = await post(
        `/episodes/${await idOf("Episode 999")}/listen-through`,
      ).expect(200);
      expect(through.body.createdIds).toHaveLength(999);
      expect((await get(`${LIST}?unheard=true`)).body.total).toBe(1);
      expect(await toListen()).toBe(0);

      await post("/episodes/listens/undo", {
        deleteListenIds: through.body.createdIds,
      }).expect(204);
      expect(await toListen()).toBe(2);
    });

    it("gives back the listens it removed, with their dates", async () => {
      const id = await idOf("Episode 1000");
      const removed = await post("/episodes/listens/batch", {
        action: "unlisten",
        episodeIds: [id],
      }).expect(200);
      expect(removed.body.removed).toHaveLength(2);

      await post("/episodes/listens/undo", {
        restore: removed.body.removed,
      }).expect(204);
      const listens = await prisma.podcastListen.findMany({
        where: { episodeId: id },
        select: { listenedAt: true },
      });
      expect(listens.map((l) => l.listenedAt?.toISOString()).sort()).toEqual(
        removed.body.removed
          .map((l: { listenedAt: string }) => l.listenedAt)
          .sort(),
      );
    });

    it("keeps an episode the source withdrew when it was listened to", async () => {
      const service = app.get(PodcastItemService, { strict: false });
      const item = await prisma.podcastItem.findFirstOrThrow({
        where: { title: "Radiolab" },
      });
      getEpisodes.mockResolvedValue({
        episodes: EPISODES.slice(2),
        complete: true,
      });
      await service.forceRefresh(item.id);

      const newest = (await get(LIST)).body.items;
      expect(newest[0].title).toBe("Episode 1000");
      expect(newest[1].title).toBe("Episode 998");
    });

    it("stars an episode once, lists it alone, and keeps it when withdrawn", async () => {
      const star = (id: string, method: "put" | "delete" = "put") =>
        request(http)
          [method](`/api/podcasts/episodes/${id}/favorite`)
          .set("Cookie", cookie)
          .expect(204);
      const kept = await idOf("Episode 997");
      const dropped = await idOf("Episode 996");
      await star(kept);
      await star(kept);
      await star(dropped);
      await star(dropped, "delete");

      const starred = await get(`${LIST}?favorite=true`);
      expect(starred.body).toMatchObject({
        total: 1,
        items: [{ title: "Episode 997", favorite: true, listenCount: 0 }],
      });
      expect((await progress()).favorites).toBe(1);

      getEpisodes.mockResolvedValue({
        episodes: EPISODES.filter(({ number }) => number! < 996),
        complete: true,
      });
      const { podcastItemId } = await prisma.podcastEntry.findUniqueOrThrow({
        where: { id: entryId },
      });
      await app
        .get(PodcastItemService, { strict: false })
        .forceRefresh(podcastItemId);
      expect((await get(LIST)).body.items[1].title).toBe("Episode 997");
    });

    it("is closed to someone who doesn't follow the show, until they start it", async () => {
      const other = e2eUser("podcasts-other");
      const otherCookie = authCookies(
        await request(http).post("/api/auth/register").send(other).expect(201),
      );
      await prisma.user.update({
        where: { email: other.email },
        data: { enabledDomains: ["PODCASTS"] },
      });
      const asOther = (path: string, body: object) =>
        request(http)
          .post(`/api/podcasts${path}`)
          .set("Cookie", otherCookie)
          .send(body);
      const episodeIds = [await idOf("Episode 1000")];

      await asOther("/episodes/listens/batch", {
        action: "listen",
        episodeIds,
      }).expect(403);
      await request(http)
        .put(`/api/podcasts/episodes/${episodeIds[0]}/favorite`)
        .set("Cookie", otherCookie)
        .expect(403);
      const [mine] = await prisma.podcastListen.findMany({
        where: { userId, episodeId: episodeIds[0] },
      });
      await asOther("/episodes/listens/undo", { deleteListenIds: [mine.id] });
      expect(await prisma.podcastListen.count({ where: { id: mine.id } })).toBe(
        1,
      );

      await prisma.podcastItem.updateMany({
        where: { title: "Radiolab" },
        data: { serial: true },
      });
      await request(http)
        .put("/api/podcasts")
        .set("Cookie", otherCookie)
        .send({ source: "PODCAST_INDEX", sourceId: GUID })
        .expect(200);
      const next = async () =>
        (await request(http).get(`${PATH}/progress`).set("Cookie", otherCookie))
          .body.next;
      // A serial show is heard from its first episode, then in order.
      expect((await next()).title).toBe("Episode 1");
      const started = await asOther("/episodes/listens/batch", {
        action: "listen",
        episodeIds: [await idOf("Episode 41")],
      }).expect(200);
      expect(started.body.started).toBe(true);
      expect((await next()).title).toBe("Episode 42");
      expect(
        await prisma.podcastEntry.findFirst({
          where: { user: { email: other.email } },
        }),
      ).toMatchObject({ status: "LISTENING", startedAt: expect.any(Date) });
    });
  });

  describe("what waits across the library", () => {
    const DAY = 24 * HOUR;
    const ids: Record<string, string> = {};
    const titles = async (query: string) =>
      (await get(`/api/podcasts?q=Shelf&${query}`)).body.items.map(
        (e: { podcast: { title: string } }) => e.podcast.title,
      );

    beforeAll(async () => {
      // [title, episodes waiting, their length, days since the last listen]
      const shows = [
        ["Shelf long", 2, 7200, 9],
        ["Shelf many", 3, 600, 30],
        ["Shelf quiet", 0, 0, 20],
        ["Shelf recent", 0, 0, 1],
      ] as const;

      for (const [title, waiting, durationSec, heardDaysAgo] of shows) {
        const heardAt = new Date(Date.now() - heardDaysAgo * DAY);
        const item = await prisma.podcastItem.create({
          data: { canonicalSource: "PODCAST_INDEX", title },
        });
        const entry = await prisma.podcastEntry.create({
          data: {
            userId,
            podcastItemId: item.id,
            status: "LISTENING",
            createdAt: new Date(Date.now() - 90 * DAY),
            startedAt: new Date(Date.now() - 60 * DAY),
          },
        });
        ids[title] = entry.id;
        await prisma.podcastEpisode.create({
          data: {
            podcastItemId: item.id,
            guid: "heard",
            title: "Heard",
            publishedAt: heardAt,
            listens: { create: { userId, listenedAt: heardAt } },
          },
        });
        await prisma.podcastEpisode.createMany({
          data: Array.from({ length: waiting }, (_, i) => ({
            podcastItemId: item.id,
            guid: `waiting-${i}`,
            title: `Waiting ${i}`,
            publishedAt: new Date(Date.now() - (i + 1) * DAY),
            durationSec,
          })),
        });
      }
    });

    afterAll(async () => {
      await prisma.podcastListen.deleteMany({
        where: { episode: { podcastItem: { title: { startsWith: "Shelf" } } } },
      });
      await prisma.podcastEntry.deleteMany({
        where: { id: { in: Object.values(ids) } },
      });
      await prisma.podcastItem.deleteMany({
        where: { title: { startsWith: "Shelf" } },
      });
    });

    it("puts the most episodes waiting first, then the latest active", async () => {
      expect(await titles("sort=waiting")).toEqual([
        "Shelf many",
        "Shelf long",
        "Shelf recent",
        "Shelf quiet",
      ]);
      expect((await titles("sort=waitingTime")).slice(0, 2)).toEqual([
        "Shelf long",
        "Shelf many",
      ]);
      expect(await titles("sort=activity")).toEqual([
        "Shelf recent",
        "Shelf long",
        "Shelf quiet",
        "Shelf many",
      ]);
    });

    it("keeps the late ones, or those up to date, and counts them alike", async () => {
      expect(await titles("sort=title&backlog=LATE")).toEqual([
        "Shelf long",
        "Shelf many",
      ]);
      expect(await titles("sort=title&backlog=UP_TO_DATE")).toEqual([
        "Shelf quiet",
        "Shelf recent",
      ]);
      expect(
        (await get("/api/podcasts/status-counts?q=Shelf&backlog=LATE")).body,
      ).toEqual([{ status: "LISTENING", count: 2 }]);
    });

    it("adds up what waits under the list's filters", async () => {
      expect((await get("/api/podcasts/backlog?q=Shelf")).body).toEqual({
        shows: 2,
        episodes: 5,
        minutes: 270,
        estimated: false,
      });
      expect(
        (await get("/api/podcasts?q=Shelf many")).body.items[0],
      ).toMatchObject({ episodesToListen: 3, waitingMin: 30 });
    });

    it("changes in bulk only what the filter shows", async () => {
      const changed = await request(http)
        .post("/api/podcasts/entries/bulk")
        .set("Cookie", cookie)
        .send({ filters: { q: "Shelf", backlog: "LATE" }, favorite: true })
        .expect(200);
      expect(changed.body).toMatchObject({ updated: 2 });
      const starred = await prisma.podcastEntry.findMany({
        where: { id: { in: Object.values(ids) }, favorite: true },
        select: { id: true },
      });
      expect(starred.map((e) => e.id).sort()).toEqual(
        [ids["Shelf long"], ids["Shelf many"]].sort(),
      );
    });
  });

  it("goes in a list like any other work", async () => {
    const list = await request(http)
      .post("/api/lists")
      .set("Cookie", cookie)
      .send({ title: "To hear", kind: "COLLECTION" })
      .expect(201);
    const { podcastItemId } = await prisma.podcastEntry.findUniqueOrThrow({
      where: { id: entryId },
    });

    await request(http)
      .post(`/api/lists/${list.body.id}/items`)
      .set("Cookie", cookie)
      .send({ targetType: "PODCAST", targetId: podcastItemId })
      .expect(201);
    await prisma.list.delete({ where: { id: list.body.id } });
  });

  it("is in both exports", async () => {
    const json = await get("/api/users/me/export");
    expect(json.body.podcasts).toEqual([
      expect.objectContaining({
        podcast: expect.objectContaining({ title: "Radiolab", sourceId: GUID }),
        status: "LISTENING",
        rating: 8.5,
        favoriteEpisodes: ["Episode 997"],
      }),
    ]);
    expect(json.body.podcastListens).toEqual([
      expect.objectContaining({
        podcast: { title: "Radiolab", sourceId: GUID },
        episodeGuid: "ep-1000",
      }),
      expect.objectContaining({ episodeTitle: "Episode 1000" }),
    ]);
  });

  it("starts afresh a show taken up again, unless what it missed counts too", async () => {
    const patch = async (body: object) =>
      (
        await request(http)
          .patch(`/api/podcasts/entries/${entryId}`)
          .set("Cookie", cookie)
          .send(body)
          .expect(200)
      ).body;
    const startedAt = new Date(Date.now() - 40.5 * 24 * HOUR).toISOString();
    await patch({ status: "DROPPED", startedAt });
    const { id: podcastItemId } = await prisma.podcastItem.findFirstOrThrow({
      where: { title: "Radiolab" },
    });
    const missed = await prisma.podcastEpisode.count({
      where: {
        podcastItemId,
        publishedAt: { gte: startedAt },
        listens: { none: { userId } },
      },
    });
    expect(missed).toBeGreaterThan(20);

    const back = await patch({ status: "LISTENING" });
    expect(back).toMatchObject({
      episodesToListen: 0,
      episodesSetAside: missed,
      // Its page still says since when it is followed.
      startedAt,
    });
    const { wave, next } = (await get(`${PATH}/progress`)).body;
    expect(wave.some((bar: { waiting: boolean }) => bar.waiting)).toBe(false);
    expect(next).toBeNull();

    expect(await patch({ countMissed: true })).toMatchObject({
      episodesToListen: missed,
      episodesSetAside: 0,
    });
    // A finished show goes on: its new season waits.
    await patch({ status: "LISTENED" });
    expect(await patch({ status: "LISTENING" })).toMatchObject({
      episodesToListen: missed,
      episodesSetAside: 0,
    });
  });

  it("changes and removes in bulk what a filter shows", async () => {
    const post = (path: string, body: object) =>
      request(http).post(path).set("Cookie", cookie).send(body);

    const changed = await post("/api/podcasts/entries/bulk", {
      filters: { q: "radio" },
      favorite: false,
    });
    expect(changed.body).toMatchObject({ updated: 1 });
    expect((await get("/api/podcasts?favorite=true")).body.total).toBe(0);

    const removed = await post("/api/podcasts/entries/bulk-delete", {
      filters: { statuses: ["DROPPED"] },
    });
    expect(removed.body).toMatchObject({ updated: 0 });
    expect((await get("/api/podcasts")).body.total).toBe(1);
  });

  it("leaves the library with its rating", async () => {
    await request(http)
      .delete(`/api/podcasts/entries/${entryId}`)
      .set("Cookie", cookie)
      .expect(204);

    expect((await get("/api/podcasts")).body.total).toBe(0);
    expect(
      await prisma.review.count({ where: { userId, targetType: "PODCAST" } }),
    ).toBe(0);
    expect(await prisma.podcastListen.count({ where: { userId } })).toBe(0);
  });

  it("reads again a show nobody followed for a while, opened or followed again", async () => {
    getEpisodes.mockResolvedValue({ episodes: EPISODES, complete: false });

    const forget = async () => {
      const old = new Date(Date.now() - 60 * 24 * HOUR);
      const show = { podcastItem: { title: "Radiolab" } };
      await prisma.podcastEntry.updateMany({
        where: show,
        data: { status: "DROPPED" },
      });
      await prisma.podcastEpisode.deleteMany({
        where: { ...show, publishedAt: { gt: old } },
      });
      await prisma.podcastItem.updateMany({
        where: { title: "Radiolab" },
        data: { lastSyncedAt: old, episodesSyncedAt: old },
      });
    };

    const newest = async () =>
      (await get(`${PATH}/episodes`)).body.items[0].title;

    await forget();
    expect(await newest()).toBe("Episode 1000");

    await forget();
    await request(http)
      .put("/api/podcasts")
      .set("Cookie", cookie)
      .send({
        source: "PODCAST_INDEX",
        sourceId: GUID,
        status: "LISTENING",
      })
      .expect(200);
    expect(await newest()).toBe("Episode 1000");
  });
});
