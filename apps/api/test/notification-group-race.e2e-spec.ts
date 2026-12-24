import { NotificationType } from "@loomkeep/shared/enums";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { NotificationService } from "../src/notifications/notification.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * A grouped bell entry ("added 6 titles") counts every addition made at
 * the same time, against real row locks (audit 2026-11-17, PRF-19).
 */
describe("Grouped notifications under concurrency (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
  });

  afterAll(() => app.close());

  it("counts every addition made at once into the one unread entry", async () => {
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-group-race"))
      .expect(201);
    const me = await request(http)
      .get("/api/users/me")
      .set("Cookie", authCookies(registered))
      .expect(200);
    const userId = me.body.id as string;
    const notifications = app.get(NotificationService);
    const dedupeKey = `list-items:race-${Date.now()}:actor`;

    await Promise.all(
      Array.from({ length: 6 }, () =>
        notifications.createOrGroup(
          {
            userId,
            type: NotificationType.LIST_ITEM_ADDED,
            title: "Actor",
            body: "added a title",
            dedupeKey,
            data: { listTitle: "Race" },
          },
          (count) => ({
            body: `added ${count} titles`,
            data: { listTitle: "Race" },
          }),
        ),
      ),
    );

    const rows = await prisma.notification.findMany({
      where: { userId, dedupeKey },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toMatchObject({ count: 6 });
    expect(rows[0].body).toBe("added 6 titles");
  });
});
