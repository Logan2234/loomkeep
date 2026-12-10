process.env.SOCIAL_ENABLED = "true";

import { ProfileAccess } from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * Reactions to activity against a real database: the grouped counts, the
 * mutual-follow check behind "Reply", and one notification per activity
 * however the reaction changes.
 */
describe("Activity reactions (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;

  const session: Record<string, string> = {};
  const username: Record<string, string> = {};
  const userId: Record<string, string> = {};

  async function signUp(key: string) {
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser(`e2e-react-${key}`))
      .expect(201);
    session[key] = authCookies(registered);
    const me = await request(http)
      .get("/api/users/me")
      .set("Cookie", session[key])
      .expect(200);
    username[key] = me.body.username;
    userId[key] = me.body.id;
    await request(http)
      .patch("/api/social/me/privacy")
      .set("Cookie", session[key])
      .send({ profileAccess: ProfileAccess.PUBLIC })
      .expect(200);
  }

  async function bobsActivity() {
    const res = await request(http)
      .get(`/api/social/users/${username.bob}/activity`)
      .set("Cookie", session.alice)
      .expect(200);
    return res.body.items[0];
  }

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
    await signUp("alice");
    await signUp("bob");

    for (const [from, to] of [
      ["alice", "bob"],
      ["bob", "alice"],
    ]) {
      await request(http)
        .post(`/api/social/users/${username[to]}/follow`)
        .set("Cookie", session[from])
        .expect(201);
    }

    await request(http)
      .post("/api/lists")
      .set("Cookie", session.bob)
      .send({ title: "Polars", kind: "COLLECTION", visibility: "PUBLIC" })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it("counts a friend's reaction and tells the author once", async () => {
    const before = await bobsActivity();
    expect(before.reactions).toMatchObject({
      counts: [],
      mine: null,
      canReact: true,
      canReply: true,
    });

    await request(http)
      .post(`/api/social/activity/${before.reactions.eventId}/react`)
      .set("Cookie", session.alice)
      .send({ emote: "LOVE" })
      .expect(201);
    await request(http)
      .post(`/api/social/activity/${before.reactions.eventId}/react`)
      .set("Cookie", session.alice)
      .send({ emote: "WOW" })
      .expect(201);

    const after = await bobsActivity();
    expect(after.reactions).toMatchObject({
      counts: [{ emote: "WOW", count: 1 }],
      mine: "WOW",
    });

    const notifications = await prisma.notification.findMany({
      where: { userId: userId.bob, type: "ACTIVITY_REACTION" },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].data).toMatchObject({
      total: 1,
      emotes: { LOVE: 1 },
      actorUsername: username.alice,
    });
  });

  it("lets the author see who reacted but not react", async () => {
    const own = await request(http)
      .get(`/api/social/users/${username.bob}/activity`)
      .set("Cookie", session.bob)
      .expect(200);
    const { eventId } = own.body.items[0].reactions;

    expect(own.body.items[0].reactions.canReact).toBe(false);
    await request(http)
      .post(`/api/social/activity/${eventId}/react`)
      .set("Cookie", session.bob)
      .send({ emote: "LIKE" })
      .expect(403);

    const reactors = await request(http)
      .get(`/api/social/activity/${eventId}/reactors`)
      .set("Cookie", session.bob)
      .expect(200);
    expect(reactors.body).toEqual([
      expect.objectContaining({
        emote: "WOW",
        user: expect.objectContaining({ username: username.alice }),
      }),
    ]);
  });

  it("refuses a thumbs-down", async () => {
    const { reactions } = await bobsActivity();

    await request(http)
      .post(`/api/social/activity/${reactions.eventId}/react`)
      .set("Cookie", session.alice)
      .send({ emote: "DISLIKE" })
      .expect(400);
  });
});
