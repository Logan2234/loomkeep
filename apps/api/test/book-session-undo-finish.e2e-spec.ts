// Read at module init: no XP is ever credited without it.
process.env.GAMIFICATION_ENABLED = "true";

import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * A session sent twice could carry the reading past its last page and finish
 * the book; deleting the extra one left it read (audit 2026-11-17, BUG-29).
 */
describe("Deleting the session that finished a book (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;
  let seeded = 0;

  const post = (url: string) => request(http).post(url).set("Cookie", cookie);
  const del = (url: string) => request(http).delete(url).set("Cookie", cookie);

  async function seedReading(): Promise<string> {
    seeded++;
    const item = await prisma.bookItem.create({
      data: {
        canonicalSource: "OPEN_LIBRARY",
        title: `Undo finish ${seeded}`,
        authors: ["E2E"],
        pageCount: 100,
      },
    });
    const entry = await prisma.bookEntry.create({
      data: {
        userId,
        bookItemId: item.id,
        status: "READING",
        editionKey: `edition-${seeded}`,
        referencePageCount: 100,
      },
    });
    return entry.id;
  }

  const read = (entryId: string, pagesRead: number) =>
    post(`/api/books/entries/${entryId}/sessions`)
      .send({
        durationMinutes: 30,
        occurredAt: new Date().toISOString(),
        pagesRead,
      })
      .expect(201);

  const bookFinished = () =>
    prisma.xpEntry.count({
      where: { userId, reason: "BOOK_FINISHED", revokedAt: null },
    });

  beforeAll(async () => {
    ({ app, http, prisma } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-book-undo-finish"))
      .expect(201);
    cookie = authCookies(registered);
    userId = (
      await request(http).get("/api/users/me").set("Cookie", cookie).expect(200)
    ).body.id;
    // A new account picks its domains at onboarding.
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["BOOKS"] },
    });
  });

  afterAll(() => app.close());

  it("reopens the reading when the deleted session was the one that finished it", async () => {
    const entryId = await seedReading();
    await read(entryId, 60);
    const extra = await read(entryId, 60);
    expect(
      await prisma.bookEntry.findUniqueOrThrow({ where: { id: entryId } }),
    ).toMatchObject({ status: "READ" });
    expect(await bookFinished()).toBe(1);

    await del(`/api/books/sessions/${extra.body.session.id}`).expect(204);

    const entry = await prisma.bookEntry.findUniqueOrThrow({
      where: { id: entryId },
      include: { readings: true },
    });
    expect(entry).toMatchObject({
      status: "READING",
      currentPage: 60,
      finishedAt: null,
    });
    expect(entry.readings).toMatchObject([
      { status: "ACTIVE", finishedAt: null, currentPage: 60 },
    ]);
    expect(await bookFinished()).toBe(0);
  });

  it("puts the book back to read when the one session that finished it goes", async () => {
    const entryId = await seedReading();
    const only = await read(entryId, 100);

    await del(`/api/books/sessions/${only.body.session.id}`).expect(204);

    const entry = await prisma.bookEntry.findUniqueOrThrow({
      where: { id: entryId },
      include: { readings: true },
    });
    expect(entry).toMatchObject({ status: "TO_READ", finishedAt: null });
    expect(entry.readings).toEqual([]);
  });

  // The same fault as a deleted session, by editing it down (audit
  // 2026-11-17, BUG-62).
  it("reopens the reading when the session that finished it loses its pages", async () => {
    const entryId = await seedReading();
    await read(entryId, 60);
    const extra = await read(entryId, 60);

    await request(http)
      .patch(`/api/books/sessions/${extra.body.session.id}`)
      .set("Cookie", cookie)
      .send({ pagesRead: 6 })
      .expect(200);

    const entry = await prisma.bookEntry.findUniqueOrThrow({
      where: { id: entryId },
      include: { readings: true },
    });
    expect(entry).toMatchObject({ status: "READING", currentPage: 66 });
    expect(entry.readings).toMatchObject([
      { status: "ACTIVE", finishedAt: null, currentPage: 66 },
    ]);
  });

  // A page typed by hand was overwritten by the next session, which started
  // again from the reading's own baseline (audit 2026-11-17, BUG-25).
  it("keeps a page typed by hand when the next session is logged", async () => {
    const entryId = await seedReading();
    await read(entryId, 10);

    await request(http)
      .patch(`/api/books/entries/${entryId}`)
      .set("Cookie", cookie)
      .send({ currentPage: 50 })
      .expect(200);
    await read(entryId, 10);

    const entry = await prisma.bookEntry.findUniqueOrThrow({
      where: { id: entryId },
      include: { readings: true },
    });
    expect(entry.currentPage).toBe(60);
    expect(entry.readings).toMatchObject([{ currentPage: 60 }]);
  });

  it("refuses a page past the edition's last one", async () => {
    const entryId = await seedReading();

    await request(http)
      .patch(`/api/books/entries/${entryId}`)
      .set("Cookie", cookie)
      .send({ currentPage: 101 })
      .expect(400);
  });

  it("keeps a book finished by hand read when one of its sessions goes", async () => {
    const entryId = await seedReading();
    const session = await read(entryId, 40);
    await request(http)
      .patch(`/api/books/entries/${entryId}`)
      .set("Cookie", cookie)
      .send({ status: "READ" })
      .expect(200);

    await del(`/api/books/sessions/${session.body.session.id}`).expect(204);

    expect(
      await prisma.bookEntry.findUniqueOrThrow({ where: { id: entryId } }),
    ).toMatchObject({ status: "READ" });
  });
});
