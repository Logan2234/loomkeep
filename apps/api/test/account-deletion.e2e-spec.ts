process.env.SOCIAL_ENABLED = "true";

import { ProfileAccess } from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { AccountDeletionService } from "../src/account/account-deletion.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * What a deleted account leaves in other members' data, against the real
 * cascades: what the privacy policy promises is erased, and nothing more.
 */
describe("Account deletion (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;

  async function signUp(local: string) {
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser(local))
      .expect(201);
    const cookie = authCookies(registered);
    const me = await request(http)
      .get("/api/users/me")
      .set("Cookie", cookie)
      .expect(200);
    return { cookie, id: me.body.id as string, username: me.body.username };
  }

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
  });

  afterAll(() => app.close());

  // A rename left the old notifications naming the old username, which the
  // deletion no longer matched (audit 2026-11-17, LEG-05).
  it("erases the other members' notifications about the account, even after a rename", async () => {
    const leaving = await signUp("e2e-leaving-actor");
    const staying = await signUp("e2e-staying-recipient");
    await request(http)
      .patch("/api/social/me/privacy")
      .set("Cookie", staying.cookie)
      .send({ profileAccess: ProfileAccess.PUBLIC })
      .expect(200);
    await request(http)
      .post(`/api/social/users/${staying.username}/follow`)
      .set("Cookie", leaving.cookie)
      .expect(201);
    await request(http)
      .patch("/api/users/me/username")
      .set("Cookie", leaving.cookie)
      .send({ username: `renamed${Date.now()}` })
      .expect(200);
    const before = await prisma.notification.count({
      where: { userId: staying.id },
    });
    expect(before).toBeGreaterThan(0);

    await app
      .get(AccountDeletionService)
      .deleteAccount(leaving.id, "admin", "e2e");

    expect(
      await prisma.notification.count({ where: { userId: staying.id } }),
    ).toBe(0);
  });

  // Only their author ever read them: once the account is gone, the earlier
  // versions of a text serve no one (audit 2026-11-17, LEG-02).
  it("keeps a review, detached, without its earlier versions", async () => {
    const author = await signUp("e2e-leaving-reviewer");
    const item = await prisma.mediaItem.create({
      data: {
        type: "MOVIE",
        canonicalSource: "TMDB",
        title: "Deleted reviewer's film",
        externalIds: {
          create: {
            source: "TMDB",
            externalId: `deleted-reviewer-${Date.now()}`,
            type: "MOVIE",
          },
        },
      },
    });
    const review = await prisma.review.create({
      data: {
        userId: author.id,
        targetType: "MEDIA",
        targetId: item.id,
        rating: 8,
        text: "Second thoughts",
        revisions: {
          create: [
            { rating: 6, text: "First draft naming my neighbour" },
            { rating: 8, text: "Second thoughts" },
          ],
        },
      },
    });

    await app
      .get(AccountDeletionService)
      .deleteAccount(author.id, "admin", "e2e");

    const kept = await prisma.review.findUnique({ where: { id: review.id } });
    expect(kept).toMatchObject({ userId: null, text: "Second thoughts" });
    expect(
      await prisma.reviewRevision.count({ where: { reviewId: review.id } }),
    ).toBe(0);
  });
});
