import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { MediaBrowseService } from "../src/media/media-browse.service";
import { MediaDetailService } from "../src/media/media-detail.service";
import { MediaEntryImportWriter } from "../src/media/media-entry-import.writer";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * Rewatching a finished title: the series is being rewatched, its progress
 * counted from the rewatch, which ends by itself once every episode is seen
 * again; the movie goes back to "to watch" until logged as rewatched.
 */
describe("Rewatch (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;

  const get = (url: string) => request(http).get(url).set("Cookie", cookie);
  const post = (url: string) => request(http).post(url).set("Cookie", cookie);
  const patch = (url: string) => request(http).patch(url).set("Cookie", cookie);

  const longAgo = new Date("2025-03-14T20:00:00Z");

  let seeded = 0;

  async function seed(type: "SERIES" | "MOVIE", episodes = 0) {
    seeded++;
    const item = await prisma.mediaItem.create({
      data: {
        type,
        canonicalSource: "TMDB",
        title: `Rewatch ${type}`,
        status: type === "MOVIE" ? "Released" : "Ended",
        // Known, so that adding it again doesn't ask the stubbed catalogue.
        movieReleaseDates: type === "MOVIE" ? [] : undefined,
        lastSyncedAt: new Date(),
        externalIds: {
          create: { source: "TMDB", externalId: `rw-${seeded}`, type },
        },
      },
    });
    const episodeIds: string[] = [];

    if (episodes > 0) {
      const season = await prisma.season.create({
        data: { mediaItemId: item.id, number: 1 },
      });

      for (let n = 1; n <= episodes; n++) {
        const episode = await prisma.episode.create({
          data: { seasonId: season.id, number: n },
        });
        episodeIds.push(episode.id);
        await prisma.episodeWatch.create({
          data: { userId, episodeId: episode.id, watchedAt: longAgo },
        });
      }
    }

    const entry = await prisma.mediaEntry.create({
      data: { userId, mediaItemId: item.id, status: "COMPLETED" },
    });
    return { entryId: entry.id, episodeIds };
  }

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-rewatch"))
      .expect(201);
    cookie = authCookies(registered);
    userId = (await get("/api/users/me").expect(200)).body.id;
    // A new account picks its domains at onboarding.
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA"] },
    });
  });

  afterAll(() => app.close());

  it("rewatches a finished series until every episode is seen again", async () => {
    const { entryId, episodeIds } = await seed("SERIES", 3);
    const [e1, e2, e3] = episodeIds;

    expect((await get(`/api/media/entries/${entryId}`)).body.status).toBe(
      "COMPLETED",
    );

    const { body: watch } = await post(`/api/media/episodes/${e2}/watches`)
      .send({})
      .expect(201);
    const started = await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: true, rewatchFromWatchId: watch.id })
      .expect(200);

    expect(started.body).toMatchObject({
      status: "REWATCHING",
      rewatching: true,
      progress: { watchedEpisodes: 1, totalEpisodes: 3 },
    });
    expect(started.body.progress.nextEpisode.episodeId).toBe(e3);

    const watching = await app
      .get(MediaBrowseService)
      .listEntries(userId, { statuses: ["REWATCHING"] });
    expect(watching.items.map((e) => e.id)).toContain(entryId);

    // The skipped first episode comes back once the end is reached.
    await post("/api/media/episodes/watches/batch")
      .send({ action: "rewatch", episodeIds: [e3] })
      .expect(200);
    const atEnd = await get(`/api/media/entries/${entryId}`).expect(200);
    expect(atEnd.body.progress.nextEpisode.episodeId).toBe(e1);

    await post(`/api/media/episodes/${e1}/watches`).send({}).expect(201);
    const finished = await get(`/api/media/entries/${entryId}`).expect(200);
    expect(finished.body).toMatchObject({
      status: "COMPLETED",
      rewatching: false,
      progress: { watchedEpisodes: 3, totalEpisodes: 3 },
    });
  });

  it("unticks the episodes during a rewatch, and marks a season seen again", async () => {
    const { entryId, episodeIds } = await seed("SERIES", 3);
    const [e1] = episodeIds;
    const { body: watch } = await post(`/api/media/episodes/${e1}/watches`)
      .send({})
      .expect(201);
    await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: true, rewatchFromWatchId: watch.id })
      .expect(200);

    const entry = await prisma.mediaEntry.findUniqueOrThrow({
      where: { id: entryId },
      include: { mediaItem: { include: { externalIds: true } } },
    });
    const sourceId = entry.mediaItem.externalIds[0].externalId;
    const episodes = async () =>
      (
        await app
          .get(MediaDetailService)
          .getMediaDetail(userId, "SERIES", sourceId)
      ).seasons[0].episodes.map((e) => [e.seen, e.watchCount]);

    expect(await episodes()).toEqual([
      [true, 2],
      [false, 1],
      [false, 1],
    ]);

    const season = await prisma.season.findFirstOrThrow({
      where: { mediaItemId: entry.mediaItemId },
    });
    await post(`/api/media/seasons/${season.id}/watches`).send({});
    const finished = await get(`/api/media/entries/${entryId}`).expect(200);
    expect(finished.body).toMatchObject({
      status: "COMPLETED",
      rewatching: false,
    });
    expect(await episodes()).toEqual([
      [true, 2],
      [true, 2],
      [true, 2],
    ]);
  });

  it("starts a rewatch asked without a viewing again from nothing seen", async () => {
    // Every episode was seen in one go (one timestamp, as "season watched"
    // writes them): none of those viewings belongs to the rewatch.
    const { entryId, episodeIds } = await seed("SERIES", 3);

    const started = await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: true })
      .expect(200);

    expect(started.body).toMatchObject({
      status: "REWATCHING",
      rewatching: true,
      progress: { watchedEpisodes: 0, totalEpisodes: 3 },
    });
    expect(started.body.progress.nextEpisode.episodeId).toBe(episodeIds[0]);
  });

  it("refuses to start a rewatch on a title not seen to the end", async () => {
    const { entryId, episodeIds } = await seed("SERIES", 3);
    await prisma.episodeWatch.deleteMany({
      where: { userId, episodeId: episodeIds[2] },
    });

    const refused = await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: true })
      .expect(409);
    expect(refused.body.code).toBe("library.rewatch_not_finished");
  });

  it("keeps accepting rewatching on a title already being rewatched", async () => {
    const { entryId, episodeIds } = await seed("SERIES", 2);
    const { body: watch } = await post(
      `/api/media/episodes/${episodeIds[0]}/watches`,
    )
      .send({})
      .expect(201);
    await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: true, rewatchFromWatchId: watch.id })
      .expect(200);

    const again = await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: true })
      .expect(200);
    expect(again.body.progress.watchedEpisodes).toBe(1);
  });

  it("stops a series' rewatch on demand", async () => {
    const { entryId, episodeIds } = await seed("SERIES", 2);
    const { body: watch } = await post(
      `/api/media/episodes/${episodeIds[0]}/watches`,
    )
      .send({})
      .expect(201);
    await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: true, rewatchFromWatchId: watch.id })
      .expect(200);

    const stopped = await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: false })
      .expect(200);
    expect(stopped.body).toMatchObject({
      status: "COMPLETED",
      rewatching: false,
    });
  });

  it("puts a seen movie back to watch until it is logged as rewatched", async () => {
    const { entryId } = await seed("MOVIE");

    const queued = await patch(`/api/media/entries/${entryId}`)
      .send({ rewatching: true })
      .expect(200);
    expect(queued.body).toMatchObject({ status: "PLANNED", rewatching: true });

    const seen = await post(`/api/media/entries/${entryId}/replays`)
      .send({})
      .expect(201);
    expect(seen.body).toMatchObject({ status: "COMPLETED", rewatching: false });
    expect(seen.body.replays).toHaveLength(1);
  });

  describe("times seen", () => {
    const entryOf = async (id: string) =>
      (await get(`/api/media/entries/${id}`).expect(200)).body;

    /** Sees the whole series again, started from its page. */
    async function rewatch(entryId: string, episodeIds: string[]) {
      await patch(`/api/media/entries/${entryId}`)
        .send({ rewatching: true })
        .expect(200);
      await post("/api/media/episodes/watches/batch")
        .send({ action: "watch", episodeIds })
        .expect(200);
    }

    it("counts a rewatch once it reaches the end, and keeps it when a new season comes", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      expect(await entryOf(entryId)).toMatchObject({
        timesSeen: 1,
        replays: [],
      });

      await patch(`/api/media/entries/${entryId}`)
        .send({ rewatching: true })
        .expect(200);
      expect((await entryOf(entryId)).timesSeen).toBe(1);

      await post("/api/media/episodes/watches/batch")
        .send({ action: "watch", episodeIds })
        .expect(200);
      const seenTwice = await entryOf(entryId);
      expect(seenTwice.timesSeen).toBe(2);
      expect(seenTwice.replays).toEqual([
        { id: expect.any(String), finishedAt: expect.any(String) },
      ]);

      const { mediaItemId } = await prisma.mediaEntry.findUniqueOrThrow({
        where: { id: entryId },
      });
      await prisma.season.create({
        data: { mediaItemId, number: 2, episodes: { create: { number: 1 } } },
      });
      expect(await entryOf(entryId)).toMatchObject({
        status: "WATCHING",
        timesSeen: 2,
      });
    });

    /** Finishes the series by its page, its first episodes seen long ago. */
    async function finished() {
      const seeded = await seed("SERIES", 2);
      const last = seeded.episodeIds[1];
      await prisma.episodeWatch.deleteMany({
        where: { userId, episodeId: last },
      });
      await post(`/api/media/episodes/${last}/watches`)
        .send({ watchedAt: "2025-04-01T20:00:00.000Z" })
        .expect(201);
      return seeded;
    }

    it("remembers when a series was first finished through a new season", async () => {
      const { entryId } = await finished();
      const first = "2025-04-01T20:00:00.000Z";
      expect(await entryOf(entryId)).toMatchObject({
        timesSeen: 1,
        firstFinishedAt: first,
      });

      const { mediaItemId } = await prisma.mediaEntry.findUniqueOrThrow({
        where: { id: entryId },
      });
      const { episodes } = await prisma.season.create({
        data: {
          mediaItemId,
          number: 2,
          episodes: {
            create: [1, 2].map((number) => ({
              number,
              airDate: new Date("2026-02-01"),
            })),
          },
        },
        include: { episodes: true },
      });
      const underWay = {
        status: "WATCHING",
        timesSeen: 1,
        firstFinishedAt: first,
      };
      expect(await entryOf(entryId)).toMatchObject(underWay);

      await post(`/api/media/episodes/${episodes[0].id}/watches`).send({});
      expect(await entryOf(entryId)).toMatchObject(underWay);
      // Unticking an episode of the new season says nothing of the first finish.
      await request(http)
        .delete(`/api/media/episodes/${episodes[0].id}/watches`)
        .set("Cookie", cookie)
        .expect(200);
      expect(await entryOf(entryId)).toMatchObject(underWay);

      await post("/api/media/episodes/watches/batch")
        .send({ action: "watch", episodeIds: episodes.map((e) => e.id) })
        .expect(200);
      expect(await entryOf(entryId)).toMatchObject({
        status: "COMPLETED",
        timesSeen: 1,
        firstFinishedAt: first,
      });
    });

    it("forgets a first finish undone by unticking", async () => {
      const { entryId, episodeIds } = await finished();
      await request(http)
        .delete(`/api/media/episodes/${episodeIds[1]}/watches`)
        .set("Cookie", cookie)
        .expect(200);
      expect(await entryOf(entryId)).toMatchObject({
        status: "WATCHING",
        timesSeen: 0,
        firstFinishedAt: null,
      });
    });

    it("puts the rewatch back under way when its last episode is unticked", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await rewatch(entryId, episodeIds);

      await request(http)
        .delete(`/api/media/episodes/${episodeIds[1]}/watches`)
        .set("Cookie", cookie)
        .expect(200);
      expect(await entryOf(entryId)).toMatchObject({
        rewatching: true,
        timesSeen: 1,
        replays: [],
        progress: { watchedEpisodes: 1, totalEpisodes: 2 },
      });

      await post(`/api/media/episodes/${episodeIds[1]}/watches`)
        .send({})
        .expect(201);
      expect(await entryOf(entryId)).toMatchObject({
        rewatching: false,
        timesSeen: 2,
      });
    });

    it("puts the rewatch back under way when a batch unticks or is undone", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await patch(`/api/media/entries/${entryId}`)
        .send({ rewatching: true })
        .expect(200);
      const batch = await post("/api/media/episodes/watches/batch")
        .send({ action: "watch", episodeIds })
        .expect(200);
      expect((await entryOf(entryId)).timesSeen).toBe(2);

      await post("/api/media/episodes/watches/undo")
        .send({
          deleteWatchIds: batch.body.created.map((w: { id: string }) => w.id),
        })
        .expect((res) => expect(res.status).toBeLessThan(300));
      expect(await entryOf(entryId)).toMatchObject({
        rewatching: true,
        timesSeen: 1,
        progress: { watchedEpisodes: 0 },
      });
    });

    it("leaves a finished rewatch alone when an extra viewing goes", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await rewatch(entryId, episodeIds);
      await post("/api/media/episodes/watches/batch")
        .send({ action: "rewatch", episodeIds: [episodeIds[0]] })
        .expect(200);

      await request(http)
        .delete(`/api/media/episodes/${episodeIds[0]}/watches`)
        .set("Cookie", cookie)
        .expect(200);
      expect(await entryOf(entryId)).toMatchObject({
        rewatching: false,
        timesSeen: 2,
      });
    });

    it("adds and removes a series' past rewatch by hand, without XP", async () => {
      const { entryId } = await seed("SERIES", 2);
      const xp = () => prisma.xpEntry.count({ where: { userId } });
      const before = await xp();

      const added = await post(`/api/media/entries/${entryId}/replays`)
        .send({ finishedAt: "2015-06-01T12:00:00.000Z" })
        .expect(201);
      expect(added.body).toMatchObject({
        status: "COMPLETED",
        timesSeen: 2,
        replays: [{ finishedAt: "2015-06-01T12:00:00.000Z" }],
      });
      expect(await xp()).toBe(before);

      await request(http)
        .delete(`/api/media/replays/${added.body.replays[0].id}`)
        .set("Cookie", cookie)
        .expect(204);
      expect((await entryOf(entryId)).timesSeen).toBe(1);
    });

    it("refuses a past rewatch of a series never finished, or dated ahead", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await post(`/api/media/entries/${entryId}/replays`)
        .send({ finishedAt: "2999-01-01T00:00:00.000Z" })
        .expect(400);

      await prisma.episodeWatch.deleteMany({
        where: { userId, episodeId: episodeIds[1] },
      });
      const refused = await post(`/api/media/entries/${entryId}/replays`)
        .send({ finishedAt: "2015-06-01T12:00:00.000Z" })
        .expect(409);
      expect(refused.body.code).toBe("library.rewatch_not_finished");
    });

    it("hides another member's rewatch behind a 404", async () => {
      const { entryId } = await seed("SERIES", 1);
      const added = await post(`/api/media/entries/${entryId}/replays`)
        .send({})
        .expect(201);
      const other = await request(http)
        .post("/api/auth/register")
        .send(e2eUser("e2e-rewatch-other"))
        .expect(201);
      const { body } = await request(http)
        .get("/api/users/me")
        .set("Cookie", authCookies(other))
        .expect(200);
      await prisma.user.update({
        where: { id: body.id },
        data: { enabledDomains: ["MEDIA"] },
      });

      await request(http)
        .delete(`/api/media/replays/${added.body.replays[0].id}`)
        .set("Cookie", authCookies(other))
        .expect(404);
    });

    it("adds a film's past rewatch without XP, and leaves it to rewatch", async () => {
      const { entryId } = await seed("MOVIE");
      await patch(`/api/media/entries/${entryId}`)
        .send({ rewatching: true })
        .expect(200);
      const before = await prisma.xpEntry.count({ where: { userId } });

      const added = await post(`/api/media/entries/${entryId}/replays`)
        .send({ finishedAt: "2015-06-01T12:00:00.000Z" })
        .expect(201);
      expect(added.body).toMatchObject({ rewatching: true, timesSeen: 2 });
      expect(await prisma.xpEntry.count({ where: { userId } })).toBe(before);
    });

    it("counts a movie's replays", async () => {
      const { entryId } = await seed("MOVIE");
      expect((await entryOf(entryId)).timesSeen).toBe(1);
      const seen = await post(`/api/media/entries/${entryId}/replays`)
        .send({})
        .expect(201);
      expect(seen.body.timesSeen).toBe(2);
    });

    it("reads the rewatches out of imported viewings, once", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      const { mediaItemId } = await prisma.mediaEntry.findUniqueOrThrow({
        where: { id: entryId },
      });
      const again = new Date("2026-01-05T20:00:00Z");
      await prisma.episodeWatch.createMany({
        data: episodeIds.map((episodeId) => ({
          userId,
          episodeId,
          watchedAt: again,
        })),
      });
      const writer = new MediaEntryImportWriter(prisma);
      await writer.recordSeriesFinishes(userId, mediaItemId);
      await writer.recordSeriesFinishes(userId, mediaItemId);

      const entry = await entryOf(entryId);
      expect(entry.timesSeen).toBe(2);
      expect(entry.replays[0].finishedAt).toBe(again.toISOString());
      expect(entry.firstFinishedAt).toBe(longAgo.toISOString());
    });
  });

  // Playing with rewatches used to leave a series in progress with every
  // episode ticked, for good.
  describe("keeps the status and the ticks together", () => {
    const entryOf = async (id: string) =>
      (await get(`/api/media/entries/${id}`).expect(200)).body;
    const startFrom = (entryId: string, rewatchFromWatchId?: string) =>
      patch(`/api/media/entries/${entryId}`)
        .send({ rewatching: true, rewatchFromWatchId })
        .expect(200);
    const batch = async (action: string, episodeIds: string[]) =>
      (
        await post("/api/media/episodes/watches/batch")
          .send({ action, episodeIds })
          .expect(200)
      ).body;

    it("starts a second rewatch from nothing, whatever ended the first", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 3);
      await startFrom(entryId);
      await batch("watch", episodeIds.slice(0, 1));
      await batch("watch", episodeIds.slice(1));
      expect((await entryOf(entryId)).status).toBe("COMPLETED");

      expect((await startFrom(entryId)).body).toMatchObject({
        status: "REWATCHING",
        rewatching: true,
        progress: { watchedEpisodes: 0 },
      });
    });

    it("logs an episode seen again seconds after, and starts from it", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 3);
      await startFrom(entryId);
      await batch("watch", episodeIds);

      const again = await post(`/api/media/episodes/${episodeIds[0]}/watches`)
        .send({ again: true })
        .expect(201);
      expect((await startFrom(entryId, again.body.id)).body).toMatchObject({
        rewatching: true,
        progress: { watchedEpisodes: 1 },
      });
      // Seen seconds ago, but before this rewatch: not the same tap twice.
      await post(`/api/media/episodes/${episodeIds[1]}/watches`)
        .send({})
        .expect(201);
      expect((await entryOf(entryId)).progress.watchedEpisodes).toBe(2);
    });

    it("counts a rewatch already whole when it is declared", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 3);
      const { created } = await batch("rewatch", episodeIds);

      expect((await startFrom(entryId, created[0].id)).body).toMatchObject({
        status: "COMPLETED",
        rewatching: false,
        timesSeen: 2,
      });
      // Confirmed twice: still the same rewatch.
      expect((await startFrom(entryId, created[0].id)).body).toMatchObject({
        rewatching: false,
        timesSeen: 2,
      });
    });

    it("no longer counts a rewatch undone while another is under way", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      const { created } = await batch("rewatch", episodeIds);
      await startFrom(entryId, created[0].id);
      expect((await startFrom(entryId)).body.timesSeen).toBe(2);

      await post("/api/media/episodes/watches/undo").send({
        deleteWatchIds: created.map((watch: { id: string }) => watch.id),
      });
      expect(await entryOf(entryId)).toMatchObject({
        rewatching: true,
        timesSeen: 1,
        progress: { watchedEpisodes: 0 },
      });
    });

    it("only takes back a viewing of the rewatch under way", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await startFrom(entryId);
      await request(http)
        .delete(`/api/media/episodes/${episodeIds[0]}/watches`)
        .set("Cookie", cookie)
        .expect(404);
    });

    it("forgets the times seen with an episode's every viewing, and finds them back on undo", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await startFrom(entryId);
      await batch("watch", episodeIds);
      expect((await entryOf(entryId)).timesSeen).toBe(2);

      const { removed } = await batch("unwatch", episodeIds.slice(0, 1));
      expect(await entryOf(entryId)).toMatchObject({
        status: "WATCHING",
        rewatching: false,
        timesSeen: 0,
      });

      await post("/api/media/episodes/watches/undo").send({ restore: removed });
      expect(await entryOf(entryId)).toMatchObject({
        status: "COMPLETED",
        rewatching: false,
        timesSeen: 2,
      });
    });
  });

  describe("where a rewatch stands among the statuses", () => {
    const entryOf = async (id: string) =>
      (await get(`/api/media/entries/${id}`).expect(200)).body;
    const change = (id: string, body: object) =>
      patch(`/api/media/entries/${id}`).send(body);
    const watch = (episodeId: string) =>
      post(`/api/media/episodes/${episodeId}/watches`).send({}).expect(201);

    async function release(entryId: string, number: number, airDate?: Date) {
      const { mediaItemId } = await prisma.mediaEntry.findUniqueOrThrow({
        where: { id: entryId },
      });
      const season = await prisma.season.create({
        data: { mediaItemId, number },
      });
      const episode = await prisma.episode.create({
        data: { seasonId: season.id, number: 1, airDate },
      });
      return episode.id;
    }

    it("ends over what was seen when it began, a season out since or not", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await change(entryId, { status: "REWATCHING" }).expect(200);
      await release(entryId, 2);
      expect(await entryOf(entryId)).toMatchObject({
        status: "REWATCHING",
        progress: { watchedEpisodes: 0, totalEpisodes: 2 },
      });

      await watch(episodeIds[0]);
      await watch(episodeIds[1]);
      expect(await entryOf(entryId)).toMatchObject({
        status: "WATCHING",
        rewatching: false,
        timesSeen: 2,
        progress: { watchedEpisodes: 2, totalEpisodes: 3 },
      });
    });

    it("is up to date with only announced episodes left, and can be rewatched", async () => {
      const { entryId } = await seed("SERIES", 2);
      await release(entryId, 2, new Date(Date.now() + 30 * 86_400_000));
      expect(await entryOf(entryId)).toMatchObject({
        status: "UP_TO_DATE",
        timesSeen: 0,
      });
      const listed = async (status: "WATCHING" | "UP_TO_DATE") =>
        (
          await app
            .get(MediaBrowseService)
            .listEntries(userId, { statuses: [status] })
        ).items.map((e) => e.id);
      expect(await listed("WATCHING")).not.toContain(entryId);
      expect(await listed("UP_TO_DATE")).toContain(entryId);

      expect((await change(entryId, { rewatching: true })).body).toMatchObject({
        status: "REWATCHING",
        progress: { totalEpisodes: 2 },
      });
    });

    it("gives up the rewatch, not the series, when dropped during one", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await change(entryId, { rewatching: true }).expect(200);
      await watch(episodeIds[0]);
      expect((await change(entryId, { status: "DROPPED" })).body).toMatchObject(
        {
          status: "COMPLETED",
          rewatching: false,
          timesSeen: 1,
        },
      );
    });

    it("refuses to drop a series seen to the end", async () => {
      const { entryId } = await seed("SERIES", 2);
      const { body } = await change(entryId, {
        status: "DROPPED",
        favorite: true,
      }).expect(409);
      expect(body.code).toBe("library.drop_finished");
      expect((await entryOf(entryId)).favorite).toBe(false);
    });

    it("counts a rewatch called done with an episode skipped", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 3);
      await change(entryId, { rewatching: true }).expect(200);
      await watch(episodeIds[0]);
      const done = await change(entryId, {
        rewatching: false,
        rewatchDone: true,
      }).expect(200);
      expect(done.body).toMatchObject({ status: "COMPLETED", timesSeen: 2 });
    });

    it("changes nothing else when the rewatch is refused", async () => {
      const { entryId } = await seed("SERIES", 1);
      await release(entryId, 2);
      await change(entryId, { status: "REWATCHING", favorite: true }).expect(
        409,
      );
      expect((await entryOf(entryId)).favorite).toBe(false);
    });

    it("rewatches in bulk only the series that can be", async () => {
      const finished = await seed("SERIES", 1);
      const started = await seed("SERIES", 1);
      await release(started.entryId, 2);
      const film = await seed("MOVIE");
      const { body } = await post("/api/media/entries/bulk")
        .send({
          ids: [finished.entryId, started.entryId, film.entryId],
          status: "REWATCHING",
        })
        .expect(200);
      expect(body).toMatchObject({ updated: 1, skipped: 2 });
      expect((await entryOf(finished.entryId)).status).toBe("REWATCHING");
      expect((await entryOf(film.entryId)).status).toBe("COMPLETED");
    });

    it("counts once a rewatch two requests end together", async () => {
      const { entryId, episodeIds } = await seed("SERIES", 2);
      await change(entryId, { rewatching: true }).expect(200);
      await Promise.all(episodeIds.map((id) => watch(id)));
      expect(await entryOf(entryId)).toMatchObject({
        status: "COMPLETED",
        timesSeen: 2,
      });
    });

    it("counts a film to see again once marked seen, from its page or the search", async () => {
      const { entryId } = await seed("MOVIE");
      const again = () => change(entryId, { rewatching: true }).expect(200);

      expect((await again()).body).toMatchObject({
        status: "PLANNED",
        rewatching: true,
        timesSeen: 1,
      });
      expect(
        (await change(entryId, { status: "COMPLETED" }).expect(200)).body,
      ).toMatchObject({ status: "COMPLETED", rewatching: false, timesSeen: 2 });

      await again();
      const { mediaItem } = await entryOf(entryId);
      await request(http)
        .put("/api/media")
        .set("Cookie", cookie)
        .send({
          source: "TMDB",
          sourceId: mediaItem.sourceId,
          type: "MOVIE",
          status: "COMPLETED",
        })
        .expect(200);
      expect(await entryOf(entryId)).toMatchObject({
        status: "COMPLETED",
        rewatching: false,
        timesSeen: 3,
      });
      // Marked seen while it already is: not once more.
      await change(entryId, { status: "COMPLETED" }).expect(200);
      expect((await entryOf(entryId)).timesSeen).toBe(3);
    });

    it("gives up seeing a film again, not the film, when dropped", async () => {
      const { entryId } = await seed("MOVIE");
      await change(entryId, { rewatching: true }).expect(200);
      expect((await change(entryId, { status: "DROPPED" })).body).toMatchObject(
        {
          status: "COMPLETED",
          rewatching: false,
          timesSeen: 1,
        },
      );
    });

    it("only sees again a film already seen", async () => {
      const { entryId } = await seed("MOVIE");
      await change(entryId, { status: "PLANNED" }).expect(200);
      await change(entryId, { rewatching: true }).expect(409);
    });

    it("adds a past rewatch nobody can date, of a film as of a series", async () => {
      for (const type of ["MOVIE", "SERIES"] as const) {
        const { entryId } = await seed(type, type === "SERIES" ? 1 : 0);
        const { body } = await post(`/api/media/entries/${entryId}/replays`)
          .send({ finishedAt: null })
          .expect(201);
        expect(body.timesSeen).toBe(2);
        expect(body.replays[0].finishedAt).toBeNull();
      }
    });
  });
});
