// SOCIAL_ENABLED is read at module init: follows 404 without it.
process.env.SOCIAL_ENABLED = "true";

import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import {
  NotificationAction,
  signAction,
} from "../src/notifications/notification-action";
import { authCookies, createE2eApp, type E2eApp, e2eUser } from "./e2e-app";

/**
 * A notification's button could be pressed again for 7 days: "follow back"
 * re-followed someone the person had unfollowed since (audit 2026-11-17,
 * SEC-14). It now acts once, while its notification is unread.
 */
describe("Notification action replay (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: E2eApp["prisma"];
  const FCM_TOKEN = "e2e-fcm-token:APA91bNotificationReplayDevice";

  async function signUp(key: string) {
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser(key))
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

  it("refuses a follow back pressed again after unfollowing", async () => {
    const fan = await signUp("e2e-replay-fan");
    const star = await signUp("e2e-replay-star");
    await request(http)
      .post("/api/notifications/push/native")
      .set("Cookie", star.cookie)
      .send({ token: FCM_TOKEN, actions: true })
      .expect(204);
    const device = await prisma.pushSubscription.findUniqueOrThrow({
      where: { endpoint: FCM_TOKEN },
    });
    const notification = await prisma.notification.create({
      data: { userId: star.id, type: "NEW_FOLLOWER", title: "New follower" },
    });
    const followBack = signAction({
      action: NotificationAction.FOLLOW_BACK,
      target: { username: fan.username },
      subscriptionId: device.id,
      notificationId: notification.id,
    });
    const act = () =>
      request(http)
        .post("/api/notifications/actions")
        .send({ token: followBack });
    const follows = () =>
      prisma.follow.count({
        where: { followerId: star.id, followeeId: fan.id },
      });

    await act().expect(204);
    expect(await follows()).toBe(1);
    await request(http)
      .delete(`/api/social/users/${fan.username}/follow`)
      .set("Cookie", star.cookie)
      .expect(200);

    await act().expect(404);
    expect(await follows()).toBe(0);
  });
});
