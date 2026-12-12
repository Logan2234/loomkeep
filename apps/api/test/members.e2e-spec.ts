process.env.SOCIAL_ENABLED = "true";

import { ProfileAccess } from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * The member search against a real database: who it never returns, the
 * friends-only exception of an account hidden from it, and friends of
 * friends as suggestions.
 */
describe("Member search (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;

  const session: Record<string, string> = {};
  const username: Record<string, string> = {};
  const QUERY = "e2e-members";

  async function signUp(
    key: string,
    profileAccess: ProfileAccess = ProfileAccess.PUBLIC,
  ) {
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser(`${QUERY}-${key}`))
      .expect(201);
    session[key] = authCookies(registered);
    const me = await request(http)
      .get("/api/users/me")
      .set("Cookie", session[key])
      .expect(200);
    username[key] = me.body.username;
    await request(http)
      .patch("/api/social/me/privacy")
      .set("Cookie", session[key])
      .send({ profileAccess })
      .expect(200);
  }

  async function befriend(a: string, b: string) {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      await request(http)
        .post(`/api/social/users/${username[to]}/follow`)
        .set("Cookie", session[from])
        .expect(201);
    }
  }

  async function search(key: string): Promise<string[]> {
    const res = await request(http)
      .get("/api/social/members")
      .query({ q: QUERY })
      .set("Cookie", session[key])
      .expect(200);
    return res.body.map((m: { username: string }) => m.username);
  }

  beforeAll(async () => {
    ({ app, http } = await createE2eApp());

    for (const key of ["me", "max", "julie", "hidden", "blocker"]) {
      await signUp(key);
    }

    await signUp("ghost", ProfileAccess.GHOST);

    await befriend("me", "max");
    await befriend("julie", "max");
    await befriend("hidden", "max");
    await request(http)
      .patch("/api/social/me/privacy")
      .set("Cookie", session.hidden)
      .send({ discoverable: false })
      .expect(200);
    await request(http)
      .post(`/api/social/users/${username.me}/block`)
      .set("Cookie", session.blocker)
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it("never returns a Figurant, a blocking account or one hidden from the search", async () => {
    const found = await search("me");

    expect(found).toEqual(
      expect.arrayContaining([username.max, username.julie]),
    );
    expect(found).not.toContain(username.ghost);
    expect(found).not.toContain(username.blocker);
    expect(found).not.toContain(username.hidden);
    expect(found).not.toContain(username.me);
    expect(found[0]).toBe(username.max);
  });

  it("still lets a friend find an account hidden from the search", async () => {
    expect(await search("max")).toContain(username.hidden);
  });

  it("suggests friends of friends, without the hidden one", async () => {
    const res = await request(http)
      .get("/api/social/members/suggestions")
      .set("Cookie", session.me)
      .expect(200);

    expect(res.body.friendsOfFriends).toEqual([
      expect.objectContaining({
        username: username.julie,
        mutualCount: 1,
        mutualNames: [`${QUERY}-max`.toUpperCase()],
      }),
    ]);
  });
});
