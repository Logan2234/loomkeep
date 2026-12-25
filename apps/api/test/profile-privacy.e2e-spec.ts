// SOCIAL_ENABLED is read through ConfigService at module init, so it has to be
// set before the app is built.
process.env.SOCIAL_ENABLED = "true";

import {
  PROFILE_PREVIEW_HEADER,
  ProfileAccess,
  type ProfilePreviewAudience,
} from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * What a profile says of each domain, from the three routes that make it up:
 * the counts, the figures and the activity. One domain is open to anyone, one
 * to friends, one to nobody.
 */
describe("A profile's privacy, domain by domain (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;

  const users = {
    owner: e2eUser("e2e-pp-owner"),
    friend: e2eUser("e2e-pp-friend"),
    stranger: e2eUser("e2e-pp-stranger"),
  };
  type Who = keyof typeof users;
  const session = {} as Record<Who, string>;
  const username = {} as Record<Who, string>;
  const ids = { game: "", book: "", album: "" };

  const as = (who: Who) => ({
    get: (url: string) => request(http).get(url).set("Cookie", session[who]),
    post: (url: string) => request(http).post(url).set("Cookie", session[who]),
    patch: (url: string) =>
      request(http).patch(url).set("Cookie", session[who]),
  });

  /** Everything the owner's profile shows this viewer, by domain. */
  async function seenBy(who: Who, preview?: ProfilePreviewAudience) {
    const read = async (url: string) => {
      const call = as(who).get(url);
      if (preview) call.set(PROFILE_PREVIEW_HEADER, preview);
      return (await call.expect(200)).body;
    };

    const profile = await read(`/api/social/users/${username.owner}`);
    const figures = await read(
      `/api/stats/profiles/${username.owner}/figures?year=2026`,
    );
    const activity = await read(
      `/api/social/users/${username.owner}/activity?page=1`,
    );
    const { year: _, ...thisYear } = figures.thisYear;

    return {
      counts: Object.fromEntries(
        profile.domains
          .filter((d: { visible: boolean }) => d.visible)
          .map((d: { domain: string; count: number }) => [d.domain, d.count])
          .filter(([domain]: [string]) =>
            ["GAMES", "BOOKS", "MUSIC"].includes(domain),
          ),
      ),
      hiddenCounts: profile.domains
        .filter((d: { visible: boolean }) => !d.visible)
        .reduce(
          (sum: number, d: { count: number; favorites: number }) =>
            sum + d.count + d.favorites,
          0,
        ),
      thisYear: Object.keys(thisYear).sort(),
      allTime: Object.keys(figures.allTime).sort(),
      activity: activity.items
        .map((event: { domain: string }) => event.domain)
        .sort(),
    };
  }

  const STRANGER = {
    counts: { GAMES: 1 },
    hiddenCounts: 0,
    thisYear: ["games"],
    allTime: ["games"],
    activity: ["GAMES"],
  };
  const FRIEND = {
    counts: { GAMES: 1, BOOKS: 1 },
    hiddenCounts: 0,
    thisYear: ["books", "games"],
    allTime: ["books", "games"],
    activity: ["BOOKS", "GAMES"],
  };

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());

    for (const who of Object.keys(users) as Who[]) {
      const registered = await request(http)
        .post("/api/auth/register")
        .send(users[who])
        .expect(201);
      session[who] = authCookies(registered);
      username[who] = (
        await as(who).get("/api/users/me").expect(200)
      ).body.username;
      await as(who)
        .patch("/api/social/me/privacy")
        .send({ profileAccess: ProfileAccess.PUBLIC })
        .expect(200);
      await as(who)
        .patch("/api/users/me")
        .send({ enabledDomains: ["GAMES", "BOOKS", "MUSIC"] })
        .expect(200);
    }

    await as("friend")
      .post(`/api/social/users/${username.owner}/follow`)
      .expect(201);
    await as("owner")
      .post(`/api/social/users/${username.friend}/follow`)
      .expect(201);

    await as("owner")
      .patch("/api/social/me/privacy")
      .send({
        settings: (
          [
            ["GAMES", "PUBLIC"],
            ["BOOKS", "FRIENDS"],
            ["MUSIC", "NONE"],
          ] as const
        ).flatMap(([domain, audience]) => [
          { domain, facet: "LIBRARY", audience },
          { domain, facet: "ACTIVITY", audience },
        ]),
      })
      .expect(200);

    const { id: userId } = await prisma.user.findUniqueOrThrow({
      where: { username: username.owner },
      select: { id: true },
    });
    const done = { favorite: true, finishedAt: new Date("2026-03-04") };
    const game = await prisma.gameItem.create({
      data: { canonicalSource: "IGDB", title: "Open game" },
    });
    const book = await prisma.bookItem.create({
      data: { canonicalSource: "OPEN_LIBRARY", title: "Friends' book" },
    });
    const album = await prisma.musicItem.create({
      data: { canonicalSource: "MUSICBRAINZ", title: "Secret album" },
    });
    Object.assign(ids, { game: game.id, book: book.id, album: album.id });
    await prisma.gameEntry.create({
      data: { userId, gameItemId: game.id, ...done },
    });
    await prisma.bookEntry.create({
      data: { userId, bookItemId: book.id, ...done },
    });
    await prisma.musicEntry.create({
      data: { userId, musicItemId: album.id, favorite: true },
    });
    await prisma.activityEvent.createMany({
      data: [
        { domain: "GAMES" as const, targetType: "GAME", targetId: game.id },
        { domain: "BOOKS" as const, targetType: "BOOK", targetId: book.id },
        { domain: "MUSIC" as const, targetType: "MUSIC", targetId: album.id },
      ].map((event) => ({
        ...event,
        userId,
        type: "ADDED",
        title: event.targetType,
      })),
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany();
    await prisma.gameItem.delete({ where: { id: ids.game } });
    await prisma.bookItem.delete({ where: { id: ids.book } });
    await prisma.musicItem.delete({ where: { id: ids.album } });
    await app.close();
  });

  it("shows a stranger what is open to anyone", async () => {
    expect(await seenBy("stranger")).toEqual(STRANGER);
  });

  it("adds what is kept for friends to a friend, and nothing more", async () => {
    expect(await seenBy("friend")).toEqual(FRIEND);
  });

  it("previews one's own profile as each of them sees it", async () => {
    expect(await seenBy("owner", "STRANGER")).toEqual(STRANGER);
    expect(await seenBy("owner", "FRIEND")).toEqual(FRIEND);
  });

  it("shows the owner everything", async () => {
    expect(await seenBy("owner")).toMatchObject({
      counts: { GAMES: 1, BOOKS: 1, MUSIC: 1 },
      activity: ["BOOKS", "GAMES", "MUSIC"],
    });
  });
});
