import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * A book logged in January as read last December counted for this year's
 * reading goal: its reading took today's date, not the one typed (audit
 * 2026-11-17, BUG-24). Games had the same two dates.
 */
describe("Finish date typed by hand (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;

  const patch = (url: string) => request(http).patch(url).set("Cookie", cookie);
  const lastDecember = "2025-12-30T00:00:00.000Z";

  async function bookEntry() {
    const item = await prisma.bookItem.create({
      data: { canonicalSource: "OPEN_LIBRARY", title: "Dated", authors: [] },
    });
    return prisma.bookEntry.create({
      data: { userId, bookItemId: item.id, status: "READING" },
    });
  }

  async function gameEntry() {
    const item = await prisma.gameItem.create({
      data: {
        canonicalSource: "IGDB",
        title: "Dated",
        genres: [],
        platforms: [],
        releaseDate: new Date("2020-01-01"),
      },
    });
    return prisma.gameEntry.create({
      data: { userId, gameItemId: item.id, status: "PLAYING" },
    });
  }

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-finish-date"))
      .expect(201);
    cookie = authCookies(registered);
    userId = (
      await request(http).get("/api/users/me").set("Cookie", cookie).expect(200)
    ).body.id;
    // A new account picks its domains at onboarding.
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["BOOKS", "GAMES"] },
    });
  });

  afterAll(() => app.close());

  it("dates the reading with the finish typed when marking a book read", async () => {
    const entry = await bookEntry();

    await patch(`/api/books/entries/${entry.id}`)
      .send({ status: "READ", finishedAt: lastDecember })
      .expect(200);

    const [reading] = await prisma.bookReading.findMany({
      where: { bookEntryId: entry.id },
    });
    expect(reading).toMatchObject({
      status: "COMPLETED",
      finishedAt: new Date(lastDecember),
    });
  });

  it("moves the reading's date when only the finish of a read book changes", async () => {
    const entry = await bookEntry();
    await patch(`/api/books/entries/${entry.id}`)
      .send({ status: "READ" })
      .expect(200);

    await patch(`/api/books/entries/${entry.id}`)
      .send({ finishedAt: lastDecember })
      .expect(200);

    const [reading] = await prisma.bookReading.findMany({
      where: { bookEntryId: entry.id },
    });
    expect(reading.finishedAt).toEqual(new Date(lastDecember));
  });

  // On a reread the entry keeps its first finish: a client sending it back
  // must not date the new reading with it.
  it("dates a reread today when the entry's first finish comes back with it", async () => {
    const entry = await bookEntry();
    await patch(`/api/books/entries/${entry.id}`)
      .send({ status: "READ", finishedAt: lastDecember })
      .expect(200);
    await patch(`/api/books/entries/${entry.id}`)
      .send({ status: "READING" })
      .expect(200);

    await patch(`/api/books/entries/${entry.id}`)
      .send({ status: "READ", finishedAt: lastDecember })
      .expect(200);

    const readings = await prisma.bookReading.findMany({
      where: { bookEntryId: entry.id },
      orderBy: { number: "desc" },
    });
    expect(readings[0].finishedAt!.getTime()).toBeGreaterThan(
      Date.now() - 60_000,
    );
  });

  it("dates the playthrough with the finish typed when completing a game", async () => {
    const entry = await gameEntry();

    await patch(`/api/games/entries/${entry.id}`)
      .send({ status: "COMPLETED", finishedAt: lastDecember })
      .expect(200);

    const [playthrough] = await prisma.gamePlaythrough.findMany({
      where: { gameEntryId: entry.id },
    });
    expect(playthrough).toMatchObject({
      status: "COMPLETED",
      finishedAt: new Date(lastDecember),
    });
  });
});
