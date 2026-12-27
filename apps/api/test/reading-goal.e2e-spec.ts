import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

describe("Reading goal (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
  });

  afterAll(async () => {
    await app.close();
  });

  async function member(name: string) {
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser(name))
      .expect(201);
    const cookie = authCookies(registered);
    const { body } = await request(http)
      .get("/api/users/me")
      .set("Cookie", cookie)
      .expect(200);
    await prisma.user.update({
      where: { id: body.id },
      data: { enabledDomains: ["BOOKS"] },
    });
    return { id: body.id as string, cookie };
  }

  it("removes the member's goal for that year, and no one else's", async () => {
    const [mine, theirs] = await Promise.all([
      member("e2e-goal-mine"),
      member("e2e-goal-theirs"),
    ]);
    await prisma.readingGoal.createMany({
      data: [
        { userId: mine.id, year: 2026, target: 24 },
        { userId: mine.id, year: 2025, target: 12 },
        { userId: theirs.id, year: 2026, target: 30 },
      ],
    });

    await request(http)
      .delete("/api/books/reading-goal/2026")
      .set("Cookie", mine.cookie)
      .expect(204);

    const left = await prisma.readingGoal.findMany({
      where: { userId: { in: [mine.id, theirs.id] } },
      select: { userId: true, year: true },
      orderBy: { year: "asc" },
    });
    expect(left).toEqual([
      { userId: mine.id, year: 2025 },
      { userId: theirs.id, year: 2026 },
    ]);
  });
});
