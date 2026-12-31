import { ErrorCode } from "@loomkeep/shared/catalog";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { ScheduledDeletionService } from "../src/account/scheduled-deletion.service";
import {
  ANIME_SUMMARY,
  authCookies,
  createE2eApp,
  e2eUser,
  progressDrift,
  type E2eApp,
} from "./e2e-app";

describe("Loomkeep API (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;

  const user = e2eUser("e2e");
  let prisma: E2eApp["prisma"];
  let sessionCookies: string;
  let entryId: string;
  let firstEpisodeId: string;
  let firstSeasonId: string;

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
  });

  afterAll(async () => {
    await app.close();
  });

  it("registers a new account", async () => {
    const response = await request(http)
      .post("/api/auth/register")
      .send(user)
      .expect(201);

    expect(response.body.user).toMatchObject({
      email: user.email,
      displayName: "E2E",
    });
    expect(authCookies(response)).toContain("loomkeep_access=");
  });

  it("rejects a duplicate email", () => {
    return request(http).post("/api/auth/register").send(user).expect(409);
  });

  it("rejects registration with a password missing a required character class", () => {
    return request(http)
      .post("/api/auth/register")
      .send({
        ...user,
        email: "e2e-weak-password@loomkeep.test",
        password: "lowercaseonly1!",
      })
      .expect(400);
  });

  it("rejects registration without accepting the terms of service", () => {
    return request(http)
      .post("/api/auth/register")
      .send({
        ...user,
        email: "e2e-no-terms@loomkeep.test",
        acceptedTerms: false,
      })
      .expect(400);
  });

  it("rejects registration without certifying the minimum age", () => {
    return request(http)
      .post("/api/auth/register")
      .send({
        ...user,
        email: "e2e-no-age@loomkeep.test",
        certifiedAge: false,
      })
      .expect(400);
  });

  it("logs in and returns HttpOnly cookies", async () => {
    const response = await request(http)
      .post("/api/auth/login")
      .send({ identifier: user.email, password: user.password })
      .expect(200);

    sessionCookies = authCookies(response);
    expect(response.body.tokens).toBeUndefined();
  });

  it("rejects unauthenticated access to the library", () => {
    return request(http).get("/api/media").expect(401);
  });

  it("returns the profile of the authenticated user", async () => {
    const response = await request(http)
      .get("/api/users/me")
      .set("Cookie", sessionCookies)
      .expect(200);

    expect(response.body).toMatchObject({
      email: user.email,
      enabledDomains: [],
      // An operator's own texts have no version to follow.
      acceptedTermsVersion: null,
    });
  });

  it("shows the account its own security history, with where it came from", async () => {
    const response = await request(http)
      .get("/api/auth/security-events")
      .set("Cookie", sessionCookies)
      .expect(200);

    // Registration posts a JSON body: the IP must survive body parsing.
    expect(response.body.items).toEqual([
      expect.objectContaining({
        type: "USER_REGISTERED",
        ip: expect.any(String),
      }),
    ]);
    expect(response.body.items[0]).not.toHaveProperty("identifier");
  });

  it("records re-acceptance of the CGU", async () => {
    const response = await request(http)
      .post("/api/users/me/accept-terms")
      .set("Cookie", sessionCookies)
      .expect(201);

    expect(response.body.acceptedTermsVersion).toEqual(expect.any(String));
  });

  it("updates enabled domains and rejects an empty list", async () => {
    const patched = await request(http)
      .patch("/api/users/me")
      .set("Cookie", sessionCookies)
      .send({ enabledDomains: ["MEDIA"] })
      .expect(200);
    expect(patched.body.enabledDomains).toEqual(["MEDIA"]);

    // At least one domain must remain; an empty list is rejected by the DTO.
    await request(http)
      .patch("/api/users/me")
      .set("Cookie", sessionCookies)
      .send({ enabledDomains: [] })
      .expect(400);

    // Restore the default so later tests see a normal account.
    await request(http)
      .patch("/api/users/me")
      .set("Cookie", sessionCookies)
      .send({ enabledDomains: ["MEDIA", "BOOKS", "GAMES"] })
      .expect(200);
  });

  it("searches the catalog (stubbed providers)", async () => {
    const response = await request(http)
      .get("/api/media/search?q=test&type=ANIME")
      .set("Cookie", sessionCookies)
      .expect(200);

    expect(response.body.items).toEqual([ANIME_SUMMARY]);
  });

  it("tracks a media: first touch persists it with seasons and episodes", async () => {
    const response = await request(http)
      .put("/api/media")
      .set("Cookie", sessionCookies)
      .send({
        source: "TMDB",
        sourceId: "4242",
        type: "ANIME",
        status: "WATCHING",
      })
      .expect(200);

    entryId = response.body.id;
    expect(response.body.mediaItem.title).toBe("Test Anime");
    expect(response.body.mediaItem.sourceId).toBe("4242");
    // Status is derived: nothing watched yet → PLANNED, regardless of the
    // WATCHING sent in the request.
    expect(response.body.status).toBe("PLANNED");
    expect(response.body.progress).toMatchObject({
      watchedEpisodes: 0,
      totalEpisodes: 3,
    });
  });

  it("lists the library with the new entry", async () => {
    const response = await request(http)
      .get("/api/media?type=ANIME")
      .set("Cookie", sessionCookies)
      .expect(200);

    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].id).toBe(entryId);
  });

  it("shows the persisted episodes on the media page", async () => {
    const response = await request(http)
      .get("/api/media/anime/4242")
      .set("Cookie", sessionCookies)
      .expect(200);

    expect(response.body.seasons).toHaveLength(1);
    expect(response.body.seasons[0].episodes).toHaveLength(3);
    firstSeasonId = response.body.seasons[0].id;
    firstEpisodeId = response.body.seasons[0].episodes[0].id;
    expect(response.body.seasons[0].episodes[0].watchCount).toBe(0);
  });

  it("marks an episode as watched and updates progress", async () => {
    await request(http)
      .post(`/api/media/episodes/${firstEpisodeId}/watches`)
      .set("Cookie", sessionCookies)
      .send({})
      .expect(201);

    const entry = await request(http)
      .get(`/api/media/entries/${entryId}`)
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(entry.body.progress).toMatchObject({
      watchedEpisodes: 1,
      totalEpisodes: 3,
    });
    expect(entry.body.status).toBe("WATCHING"); // 1 of 3 → in progress
  });

  it("supports rewatches: same episode again bumps the count, not the progress", async () => {
    // Dated apart from the first viewing, logged seconds ago: the same
    // episode sent again within 10 seconds is a double tap, not a rewatch.
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await request(http)
      .post(`/api/media/episodes/${firstEpisodeId}/watches`)
      .set("Cookie", sessionCookies)
      .send({ watchedAt: yesterday.toISOString() })
      .expect(201);

    const episodes = await request(http)
      .get("/api/media/anime/4242")
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(episodes.body.seasons[0].episodes[0].watchCount).toBe(2);

    const entry = await request(http)
      .get(`/api/media/entries/${entryId}`)
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(entry.body.progress).toMatchObject({
      watchedEpisodes: 1,
      totalEpisodes: 3,
    });
  });

  it("marks a whole season without inflating already-watched episodes, skipping unaired ones", async () => {
    // Episode 1 is already watched (twice); watchSeason fills episode 2 but
    // skips episode 3, whose air date is still in the future.
    await request(http)
      .post(`/api/media/seasons/${firstSeasonId}/watches`)
      .set("Cookie", sessionCookies)
      .expect(204);

    const episodes = await request(http)
      .get("/api/media/anime/4242")
      .set("Cookie", sessionCookies)
      .expect(200);
    const eps = episodes.body.seasons[0].episodes;
    expect(eps.map((e: { watchCount: number }) => e.watchCount)).toEqual([
      2, 1, 0,
    ]);

    const entry = await request(http)
      .get(`/api/media/entries/${entryId}`)
      .set("Cookie", sessionCookies)
      .expect(200);
    // Only episode 3 left, not aired yet → UP_TO_DATE, not COMPLETED.
    expect(entry.body.status).toBe("UP_TO_DATE");
  });

  it("rejects marking an unaired episode as watched, directly or via watch-through", async () => {
    const episodes = await request(http)
      .get("/api/media/anime/4242")
      .set("Cookie", sessionCookies)
      .expect(200);
    const futureEpisodeId = episodes.body.seasons[0].episodes[2].id;

    const rejected = await request(http)
      .post(`/api/media/episodes/${futureEpisodeId}/watches`)
      .set("Cookie", sessionCookies)
      .send({})
      .expect(400);

    // Envelope shape (AllExceptionsFilter): a migrated AppException carries
    // a translatable code, not just a raw English message.
    expect(rejected.body).toMatchObject({
      statusCode: 400,
      code: ErrorCode.LibraryEpisodeNotAired,
    });
    expect(rejected.body.requestId).toEqual(expect.any(String));

    await request(http)
      .post(`/api/media/episodes/${futureEpisodeId}/watch-through`)
      .set("Cookie", sessionCookies)
      .expect(400);
  });

  it("returns upcoming episodes of tracked series in the calendar", async () => {
    const response = await request(http)
      .get("/api/library/calendar")
      .set("Cookie", sessionCookies)
      .expect(200);

    // Only episode 3 has a future air date.
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({
      entryId,
      episodeAlertsMuted: false,
      seasonNumber: 1,
      episodeNumber: 3,
      episodeTitle: "Episode 3",
      // Episodes 1 and 2 were watched through the season above.
      episodesBehind: 0,
    });
    expect(response.body[0].mediaItem.title).toBe("Test Anime");
  });

  // Films are now picked in SQL, on a release date still to come in their
  // JSON (audit 2026-11-17, PRF-13).
  it("lists a tracked film's release to come, and not one already out", async () => {
    const me = await request(http)
      .get("/api/users/me")
      .set("Cookie", sessionCookies)
      .expect(200);
    const film = (title: string, date: string) =>
      prisma.mediaItem.create({
        data: {
          type: "MOVIE",
          canonicalSource: "TMDB",
          title,
          status: "Released",
          movieReleaseDates: [{ country: "FR", date, type: 3 }],
          entries: { create: { userId: me.body.id, status: "PLANNED" } },
        },
      });
    const coming = await film("Coming film", "2999-01-01");
    const out = await film("Out film", "2001-01-01");

    try {
      const response = await request(http)
        .get("/api/library/calendar")
        .set("Cookie", sessionCookies)
        .set("Accept-Language", "fr-FR")
        .expect(200);
      const titles = (
        response.body as { mediaItem: { title: string } | null }[]
      ).map((entry) => entry.mediaItem?.title);

      expect(titles).toContain("Coming film");
      expect(titles).not.toContain("Out film");
    } finally {
      // An entry keeps its work (Restrict): it goes first.
      await prisma.mediaEntry.deleteMany({
        where: { mediaItemId: { in: [coming.id, out.id] } },
      });
      await prisma.mediaItem.deleteMany({
        where: { id: { in: [coming.id, out.id] } },
      });
    }
  });

  it("serves the unified media page with metadata + the user's state", async () => {
    await request(http).get("/api/media/anime/4242").expect(401);

    const response = await request(http)
      .get("/api/media/anime/4242")
      .set("Cookie", sessionCookies)
      .expect(200);

    expect(response.body.title).toBe("Test Anime");
    expect(response.body.airingFinished).toBe(true);
    expect(response.body.seasons[0].episodes[0].watchCount).toBeGreaterThan(0);
    expect(response.body.entry).not.toBeNull();
    expect(response.body.entry.status).toBe("UP_TO_DATE");
  });

  it("keeps a manual dropped override until the user resumes", async () => {
    await request(http)
      .patch(`/api/media/entries/${entryId}`)
      .set("Cookie", sessionCookies)
      .send({ status: "DROPPED" })
      .expect(200);

    const dropped = await request(http)
      .get(`/api/media/entries/${entryId}`)
      .set("Cookie", sessionCookies)
      .expect(200);
    // Override wins over the derived status.
    expect(dropped.body.status).toBe("DROPPED");

    // Resume → back to the derived status.
    await request(http)
      .patch(`/api/media/entries/${entryId}`)
      .set("Cookie", sessionCookies)
      .send({ status: "WATCHING" })
      .expect(200);
    const resumed = await request(http)
      .get(`/api/media/entries/${entryId}`)
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(resumed.body.status).toBe("UP_TO_DATE");
  });

  it("marks episodes through a chosen one, excluding specials", async () => {
    // A fresh media so earlier watches don't interfere.
    const created = await request(http)
      .put("/api/media")
      .set("Cookie", sessionCookies)
      .send({ source: "TMDB", sourceId: "5555", type: "ANIME" })
      .expect(200);
    const newEntryId = created.body.id;

    const before = await request(http)
      .get("/api/media/anime/5555")
      .set("Cookie", sessionCookies)
      .expect(200);
    const eps = before.body.seasons[0].episodes;

    // Watch through episode 2 → episodes 1 and 2, not 3.
    await request(http)
      .post(`/api/media/episodes/${eps[1].id}/watch-through`)
      .set("Cookie", sessionCookies)
      .expect(204);

    const after = await request(http)
      .get("/api/media/anime/5555")
      .set("Cookie", sessionCookies)
      .expect(200);
    const counts = after.body.seasons[0].episodes.map(
      (e: { watchCount: number }) => e.watchCount,
    );
    expect(counts).toEqual([1, 1, 0]);

    const entry = await request(http)
      .get(`/api/media/entries/${newEntryId}`)
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(entry.body.progress).toMatchObject({
      watchedEpisodes: 2,
      totalEpisodes: 3,
    });
    expect(entry.body.status).toBe("UP_TO_DATE");

    // Undo watching episode 2 → back to 1 watched.
    await request(http)
      .delete(`/api/media/episodes/${eps[1].id}/watches`)
      .set("Cookie", sessionCookies)
      .expect(200);

    const undone = await request(http)
      .get("/api/media/anime/5555")
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(
      undone.body.seasons[0].episodes.map(
        (e: { watchCount: number }) => e.watchCount,
      ),
    ).toEqual([1, 0, 0]);

    // #4 "Resume": next up is now episode 2 (first unwatched, released).
    const resume = await request(http)
      .get(`/api/media/entries/${newEntryId}`)
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(resume.body.progress.nextEpisode).toMatchObject({
      episodeId: eps[1].id,
      episodeNumber: 2,
    });

    const watchCounts = async () => {
      const res = await request(http)
        .get("/api/media/anime/5555")
        .set("Cookie", sessionCookies)
        .expect(200);
      return res.body.seasons[0].episodes.map(
        (e: { watchCount: number }) => e.watchCount,
      );
    };

    const batch = (action: string, episodeIds: string[]) =>
      request(http)
        .post("/api/media/episodes/watches/batch")
        .set("Cookie", sessionCookies)
        .send({ action, episodeIds })
        .expect(200);
    const undo = (body: object) =>
      request(http)
        .post("/api/media/episodes/watches/undo")
        .set("Cookie", sessionCookies)
        .send(body)
        .expect(204);

    // A bulk mark skips what's already watched, and undoing takes it back.
    const marked = await batch("watch", [eps[0].id, eps[1].id]);
    expect(marked.body.created).toEqual([
      { id: expect.any(String), episodeId: eps[1].id },
    ]);
    expect(await watchCounts()).toEqual([1, 1, 0]);
    await undo({
      deleteWatchIds: marked.body.created.map((w: { id: string }) => w.id),
    });
    expect(await watchCounts()).toEqual([1, 0, 0]);

    // A bulk rewatch only touches what's watched.
    const rewatched = await batch("rewatch", [eps[0].id, eps[1].id]);
    expect(rewatched.body.created).toHaveLength(1);
    expect(await watchCounts()).toEqual([2, 0, 0]);

    // A bulk unmark removes every viewing; undoing restores their dates.
    const removed = await batch("unwatch", [eps[0].id]);
    expect(removed.body.removed).toHaveLength(2);
    expect(await watchCounts()).toEqual([0, 0, 0]);
    await undo({ restore: removed.body.removed });
    expect(await watchCounts()).toEqual([2, 0, 0]);
    const restored = await request(http)
      .get(`/api/media/anime/5555`)
      .set("Cookie", sessionCookies)
      .expect(200);
    const dates = (rows: { watchedAt: string | null }[]) =>
      rows.map((w) => w.watchedAt).sort();
    expect(dates(restored.body.seasons[0].episodes[0].watches)).toEqual(
      dates(removed.body.removed),
    );

    await request(http)
      .delete(`/api/media/episodes/${eps[0].id}/watches`)
      .set("Cookie", sessionCookies)
      .expect(200);

    // The media detail exposes each viewing's date.
    const detail = await request(http)
      .get(`/api/media/anime/5555`)
      .set("Cookie", sessionCookies)
      .expect(200);
    const firstEp = detail.body.seasons[0].episodes[0];
    expect(firstEp.watches).toHaveLength(1);
    expect(firstEp.watches[0].watchedAt).toBeDefined();
  });

  // Ranking and filtering the library read progress materialized on each
  // row by database triggers: after every watch, rewatch, season and
  // watch-through above (and their undo), it still matches the watches.
  it("keeps the stored library progress equal to the watches", async () => {
    const drift = await progressDrift(prisma);

    expect(drift.watchedEntries).toBeGreaterThan(0);
    expect(drift).toMatchObject({ entries: 0, media: 0 });
  });

  it("notifications: scan, history and counts respond", async () => {
    await request(http)
      .post("/api/notifications/scan")
      .set("Cookie", sessionCookies)
      .expect(204);

    await request(http)
      .post("/api/notifications/read")
      .set("Cookie", sessionCookies)
      .expect(204);

    const history = await request(http)
      .get("/api/notifications/history?unread=true")
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(history.body).toEqual({ items: [], hasMore: false });

    await request(http)
      .post("/api/notifications/seen")
      .set("Cookie", sessionCookies)
      .expect(204);
    const counts = await request(http)
      .get("/api/notifications/counts")
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(counts.body).toEqual({ unread: 0, unseen: 0 });

    await request(http)
      .patch("/api/notifications/missing/unread")
      .set("Cookie", sessionCookies)
      .expect(404);
    await request(http)
      .delete("/api/notifications/missing")
      .set("Cookie", sessionCookies)
      .expect(404);
  });

  it("push: registers and forgets the Android app's FCM token", async () => {
    const token = "e2e-fcm-token:APA91bAndroidAppRegistrationToken";

    await request(http)
      .post("/api/notifications/push/native")
      .set("Cookie", sessionCookies)
      .send({ token })
      .expect(204);
    await expect(
      prisma.pushSubscription.findUnique({ where: { endpoint: token } }),
    ).resolves.toMatchObject({ platform: "ANDROID", p256dh: null, auth: null });

    await request(http)
      .post("/api/notifications/push/native")
      .set("Cookie", sessionCookies)
      .send({ token: "not a token" })
      .expect(400);

    await request(http)
      .delete("/api/notifications/push/native")
      .set("Cookie", sessionCookies)
      .send({ token })
      .expect(204);
    await expect(
      prisma.pushSubscription.findUnique({ where: { endpoint: token } }),
    ).resolves.toBeNull();
  });

  it("media extras: returns where-to-watch, cast and similar", async () => {
    const res = await request(http)
      .get("/api/media/tmdb/5555/extras?type=ANIME")
      .set("Cookie", sessionCookies)
      .expect(200);
    expect(res.body.watchProviders).toBeDefined();
    expect(Array.isArray(res.body.cast)).toBe(true);
    expect(Array.isArray(res.body.similar)).toBe(true);
  });

  it("exports all account data (profile, library, watches)", async () => {
    // A stale confirmation asks for a fresh one first, and that refused call
    // doesn't use up the hour: the confirmed retry goes through (audit
    // 2026-11-17, SEC-20).
    await prisma.refreshToken.updateMany({
      where: { user: { email: user.email } },
      data: { reauthenticatedAt: new Date(Date.now() - 30 * 60_000) },
    });
    await request(http)
      .get("/api/users/me/export")
      .set("Cookie", sessionCookies)
      .expect(403)
      .expect(({ body }) =>
        expect(body.code).toBe(ErrorCode.AuthReauthRequired),
      );
    await request(http)
      .post("/api/auth/reauth")
      .set("Cookie", sessionCookies)
      .send({ method: "password", password: user.password })
      .expect(200);

    const res = await request(http)
      .get("/api/users/me/export")
      .set("Cookie", sessionCookies)
      .expect(200);

    expect(res.body.exportedAt).toBeDefined();
    expect(res.body.account.email).toBe(user.email);
    // Never leak the password hash in an export.
    expect(res.body.account.passwordHash).toBeUndefined();

    // The suite tracked media and watched episodes, so both are present.
    expect(res.body.library.length).toBeGreaterThan(0);
    expect(res.body.library[0].media.title).toBeDefined();
    expect(res.body.library[0].media.sourceId).toBeDefined();
    expect(res.body.episodeWatches.length).toBeGreaterThan(0);
    expect(res.body.episodeWatches[0]).toMatchObject({
      seasonNumber: expect.any(Number),
      episodeNumber: expect.any(Number),
    });
  });

  it("rotates refresh tokens: the old one is consumed", async () => {
    const response = await request(http)
      .post("/api/auth/refresh")
      .set("Cookie", sessionCookies)
      .expect(204);

    const oldCookies = sessionCookies;
    sessionCookies = authCookies(response);

    // Presented again this soon, the old token reads as another tab of the
    // same browser: no refresh cookie, which would replace that tab's.
    const replay = await request(http)
      .post("/api/auth/refresh")
      .set("Cookie", oldCookies)
      .expect(204);
    expect(String(replay.headers["set-cookie"])).not.toContain(
      "loomkeep_refresh",
    );

    await request(http)
      .get("/api/auth/sessions")
      .set("Cookie", sessionCookies)
      .expect(200);
  });

  it("logs out: the refresh token becomes unusable", async () => {
    await request(http)
      .post("/api/auth/logout")
      .set("Cookie", sessionCookies)
      .expect(204);
    await request(http)
      .post("/api/auth/refresh")
      .set("Cookie", sessionCookies)
      .expect(401);
  });

  it("tracks device sessions and rotates them in place", async () => {
    const u = {
      email: "e2e-sessions@loomkeep.test",
      password: "Sessions-1!",
      displayName: "Sessions",
      acceptedTerms: true,
      certifiedAge: true,
    };
    const reg = await request(http)
      .post("/api/auth/register")
      .send(u)
      .set("user-agent", "DeviceA")
      .expect(201);
    let cookiesA = authCookies(reg);

    // Registration opened exactly one session, labelled with its User-Agent.
    let list = await request(http)
      .get("/api/auth/sessions")
      .set("Cookie", cookiesA)
      .expect(200);
    expect(list.body).toHaveLength(1);
    const original = list.body[0];
    expect(original.userAgent).toBe("DeviceA");

    // Rotation updates the same row in place: same id and createdAt, not a new session.
    const rot = await request(http)
      .post("/api/auth/refresh")
      .set("Cookie", cookiesA)
      .expect(204);
    cookiesA = authCookies(rot);
    list = await request(http)
      .get("/api/auth/sessions")
      .set("Cookie", cookiesA)
      .expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].id).toBe(original.id);
    expect(list.body[0].createdAt).toBe(original.createdAt);

    // A second login opens a distinct device.
    const login2 = await request(http)
      .post("/api/auth/login")
      .send({ identifier: u.email, password: u.password })
      .set("user-agent", "DeviceB")
      .expect(200);
    const cookiesB = authCookies(login2);

    list = await request(http)
      .get("/api/auth/sessions")
      .set("Cookie", cookiesB)
      .expect(200);
    expect(list.body).toHaveLength(2);

    // Another machine sending DeviceA's exact User-Agent is still another
    // browser: signing in there leaves DeviceA's session alone.
    const login3 = await request(http)
      .post("/api/auth/login")
      .send({ identifier: u.email, password: u.password })
      .set("user-agent", "DeviceA")
      .expect(200);
    // Signing in again on that browser replaces its own session, and only it.
    await request(http)
      .post("/api/auth/login")
      .send({ identifier: u.email, password: u.password })
      .set("user-agent", "DeviceA")
      .set("Cookie", authCookies(login3))
      .expect(200);
    list = await request(http)
      .get("/api/auth/sessions")
      .set("Cookie", cookiesB)
      .expect(200);
    expect(list.body).toHaveLength(3);
    expect(list.body.map((s: { id: string }) => s.id)).toContain(original.id);

    // Revoke every other device: only the current cookie session survives.
    await request(http)
      .delete("/api/auth/sessions")
      .set("Cookie", cookiesB)
      .expect(204);
    list = await request(http)
      .get("/api/auth/sessions")
      .set("Cookie", cookiesB)
      .expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].isCurrent).toBe(true);

    // Revoking a single session by id works too — and revoking your own takes
    // effect on the very next call. The access token stays cryptographically
    // valid for up to 15 more minutes, but JwtAuthGuard checks its `sid`
    // against a live session, so the cookie is dead the moment the row is.
    await request(http)
      .delete(`/api/auth/sessions/${list.body[0].id}`)
      .set("Cookie", cookiesB)
      .expect(204);
    await request(http)
      .get("/api/auth/sessions")
      .set("Cookie", cookiesB)
      .expect(401);
  });

  // Two tabs share the cookies, so they refresh with the same token at the
  // same instant. The loser must not be taken for a thief: the session lives.
  it("survives two tabs refreshing with the same token at once", async () => {
    const u = {
      email: "e2e-two-tabs@loomkeep.test",
      password: "Two-Tabs-1!",
      displayName: "Two tabs",
      acceptedTerms: true,
      certifiedAge: true,
    };
    const reg = await request(http)
      .post("/api/auth/register")
      .send(u)
      .expect(201);
    const cookies = authCookies(reg);

    const [first, second] = await Promise.all([
      request(http).post("/api/auth/refresh").set("Cookie", cookies),
      request(http).post("/api/auth/refresh").set("Cookie", cookies),
    ]);
    expect([first.status, second.status]).toEqual([204, 204]);
    // One rotation only: a second refresh cookie would void the first.
    const rotated = [first, second].filter((res) =>
      String(res.headers["set-cookie"]).includes("loomkeep_refresh"),
    );
    expect(rotated).toHaveLength(1);
    const [winner] = rotated;

    await request(http)
      .get("/api/auth/sessions")
      .set("Cookie", authCookies(winner))
      .expect(200);
  });

  // A phone closes the app before the WebView saved the new cookie, or the
  // answer is lost on the way: it comes back with the token it had.
  it("keeps a session whose new refresh cookie never reached the device", async () => {
    const u = {
      email: "e2e-lost-cookie@loomkeep.test",
      password: "Lost-Cookie-1!",
      displayName: "Lost cookie",
      acceptedTerms: true,
      certifiedAge: true,
    };
    const reg = await request(http)
      .post("/api/auth/register")
      .send(u)
      .expect(201);
    const refresh = (cookies: string) =>
      request(http).post("/api/auth/refresh").set("Cookie", cookies);
    const outliveGrace = () =>
      prisma.refreshToken.updateMany({
        where: { user: { email: u.email } },
        data: { lastUsedAt: new Date(Date.now() - 60_000) },
      });
    const kept = authCookies(reg);

    // Lost twice in a row, then received.
    await refresh(kept).expect(204);
    await outliveGrace();
    await refresh(kept).expect(204);
    await outliveGrace();
    const received = authCookies(await refresh(kept).expect(204));

    // Once the new one is used, the old one is a replay: the session goes.
    const latest = authCookies(await refresh(received).expect(204));
    await prisma.consumedRefreshToken.updateMany({
      where: { session: { user: { email: u.email } } },
      data: { createdAt: new Date(Date.now() - 60_000) },
    });
    await refresh(kept).expect(401);
    await refresh(latest).expect(401);
  });

  it("schedules the deletion, then deletes the account and wipes access to it", async () => {
    // Throwaway account so the shared suite user stays intact.
    const victim = {
      email: "e2e-delete@loomkeep.test",
      password: "Delete-me-1!",
      displayName: "Delete",
      acceptedTerms: true,
      certifiedAge: true,
    };
    const registered = await request(http)
      .post("/api/auth/register")
      .send(victim)
      .expect(201);
    const victimCookies = authCookies(registered);

    // Signing in counted as a confirmation; a few minutes on, it no longer
    // does for something this final.
    await prisma.refreshToken.updateMany({
      where: { user: { email: victim.email } },
      data: { reauthenticatedAt: new Date(Date.now() - 3 * 60_000) },
    });
    await request(http)
      .post("/api/users/me/deletion")
      .set("Cookie", victimCookies)
      .send({})
      .expect(403)
      .expect(({ body }) =>
        expect(body.code).toBe(ErrorCode.AuthReauthRequired),
      );
    await request(http)
      .post("/api/auth/reauth")
      .set("Cookie", victimCookies)
      .send({ method: "password", password: "wrong" })
      .expect(400);
    await request(http)
      .post("/api/auth/reauth")
      .set("Cookie", victimCookies)
      .send({ method: "password", password: victim.password })
      .expect(200);

    const scheduled = await request(http)
      .post("/api/users/me/deletion")
      .set("Cookie", victimCookies)
      .send({ reason: "NOT_USING" })
      .expect(200);
    // Nothing changes until the date: the account keeps working.
    await request(http)
      .get("/api/users/me")
      .set("Cookie", victimCookies)
      .expect(200)
      .expect(({ body }) =>
        expect(body.deletionScheduledFor).toBe(scheduled.body.scheduledFor),
      );

    // Fourteen days on, the daily job carries it out.
    await prisma.user.update({
      where: { email: victim.email },
      data: { deletionScheduledFor: new Date(Date.now() - 1000) },
    });
    await app.get(ScheduledDeletionService).scan();
    expect(
      await prisma.accountDeletionFeedback.count({
        where: { reason: "NOT_USING" },
      }),
    ).toBeGreaterThan(0);

    // Every session went with the account: the access token, though not
    // expired yet, no longer gets in…
    await request(http)
      .get("/api/users/me")
      .set("Cookie", victimCookies)
      .expect(401);
    // …and the credentials no longer authenticate.
    await request(http)
      .post("/api/auth/login")
      .send({ identifier: victim.email, password: victim.password })
      .expect(401);
  });
});
