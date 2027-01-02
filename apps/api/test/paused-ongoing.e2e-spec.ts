import { INestApplication } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import request from "supertest";
import { App } from "supertest/types";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

/**
 * Paused (games and books) and ongoing (games without an end) are chosen by
 * hand: a session may take a paused work up again, nothing else moves them.
 */
describe("Paused and ongoing works (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;
  let seeded = 0;

  const send = (
    method: "get" | "post" | "patch" | "delete",
    url: string,
    body?: object,
  ) => request(http)[method](`/api${url}`).set("Cookie", cookie).send(body);

  /** A game or a book of the reader's, with its session endpoints. */
  function domain(name: "games" | "books") {
    const active = name === "games" ? "PLAYING" : "READING";
    const todo = name === "games" ? "BACKLOG" : "TO_READ";
    const done = name === "games" ? "COMPLETED" : "READ";

    return {
      name,
      active,
      todo,
      done,
      async seed(status: string, sessionDays: number[] = []) {
        seeded++;
        const title = `Pause ${seeded}`;
        let id: string;

        if (name === "games") {
          const item = await prisma.gameItem.create({
            data: { canonicalSource: "IGDB", title, releaseDate: daysAgo(999) },
          });
          id = (
            await prisma.gameEntry.create({
              data: { userId, gameItemId: item.id },
            })
          ).id;
        } else {
          const item = await prisma.bookItem.create({
            data: { canonicalSource: "OPEN_LIBRARY", title, authors: ["E2E"] },
          });
          id = (
            await prisma.bookEntry.create({
              data: {
                userId,
                bookItemId: item.id,
                editionKey: `pause-${seeded}`,
                referencePageCount: 500,
              },
            })
          ).id;
        }

        for (const day of sessionDays) await this.session(id, day);
        if (status !== todo)
          await send("patch", `/${name}/entries/${id}`, { status }).expect(200);
        return id;
      },
      session: (id: string, days: number) =>
        send("post", `/${name}/entries/${id}/sessions`, {
          durationMinutes: 30,
          occurredAt: daysAgo(days).toISOString(),
          ...(name === "books" ? { pagesRead: 5 } : {}),
        }).expect(201),
      status: async (id: string) =>
        (await send("get", `/${name}/entries/${id}`).expect(200)).body.status,
      change: (id: string, status: string) =>
        send("patch", `/${name}/entries/${id}`, { status }),
    };
  }

  beforeAll(async () => {
    vi.spyOn(ThrottlerGuard.prototype, "canActivate").mockResolvedValue(true);
    ({ app, http, prisma } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(e2eUser("e2e-paused"))
      .expect(201);
    cookie = authCookies(registered);
    userId = (await send("get", "/users/me").expect(200)).body.id;
    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["GAMES", "BOOKS"] },
    });
  });

  afterAll(() => app.close());

  describe.each(["games", "books"] as const)("%s", (name) => {
    const works = domain(name);

    it("is paused from to do, under way or dropped, never once finished", async () => {
      for (const from of [works.todo, works.active, "DROPPED"]) {
        const id = await works.seed(from);
        await works.change(id, "PAUSED").expect(200);
        expect(await works.status(id)).toBe("PAUSED");
      }

      const finished = await works.seed(works.done);
      const { body } = await works.change(finished, "PAUSED").expect(409);
      expect(body.code).toBe("library.pause_refused");
      expect(await works.status(finished)).toBe(works.done);
    });

    it("is taken up again by a new session, not by one logged long after", async () => {
      const id = await works.seed("PAUSED", [20]);
      await works.session(id, 25);
      expect(await works.status(id)).toBe("PAUSED");
      await works.session(id, 0);
      expect(await works.status(id)).toBe(works.active);

      const never = await works.seed("PAUSED");
      await works.session(never, 90);
      expect(await works.status(never)).toBe("PAUSED");
    });

    it("stays paused when its sessions are corrected or removed", async () => {
      const id = await works.seed("PAUSED", [20, 10]);
      const { body } = await send("get", `/${name}/entries/${id}/sessions`);
      const [last, first] = body.items;

      await send("patch", `/${name}/sessions/${last.id}`, {
        durationMinutes: 45,
      }).expect(200);
      expect(await works.status(id)).toBe("PAUSED");

      for (const session of [last, first]) {
        await send("delete", `/${name}/sessions/${session.id}`).expect(204);
        expect(await works.status(id)).toBe("PAUSED");
      }
    });

    it("is still finished, dropped or taken up by hand", async () => {
      for (const to of [works.active, works.done, "DROPPED"]) {
        const id = await works.seed("PAUSED", [5]);
        await works.change(id, to).expect(200);
        expect(await works.status(id)).toBe(to);
      }
    });

    it("has its own filter, apart from what is only left alone", async () => {
      const paused = await works.seed("PAUSED", [60]);
      const leftAlone = await works.seed(works.active, [60]);
      const ids = async (status: string) =>
        (
          await send("get", `/${name}?status=${status}&pageSize=100`).expect(
            200,
          )
        ).body.items.map((e: { id: string }) => e.id);

      expect(await ids("PAUSED")).toContain(paused);
      expect(await ids("PAUSED")).not.toContain(leftAlone);
      expect(await ids(works.active)).toContain(leftAlone);

      const counts = (await send("get", `/${name}/status-counts`).expect(200))
        .body as { status: string; count: number }[];
      for (const { status, count } of counts)
        expect([status, count]).toEqual([status, (await ids(status)).length]);
    });

    it("pauses in bulk only what can be", async () => {
      const active = await works.seed(works.active);
      const finished = await works.seed(works.done);
      const { body } = await send("post", `/${name}/entries/bulk`, {
        ids: [active, finished],
        status: "PAUSED",
      }).expect(200);
      expect(body).toMatchObject({ updated: 1, skipped: 1 });
    });

    it("tells followers nothing of a pause, nor of its end", async () => {
      const id = await works.seed(works.active);
      const events = () => prisma.activityEvent.count({ where: { userId } });
      const before = await events();
      await works.change(id, "PAUSED").expect(200);
      await works.change(id, works.active).expect(200);
      expect(await events()).toBe(before);
    });
  });

  describe("a game without an end", () => {
    const games = domain("games");

    it("stays ongoing whatever is played or removed", async () => {
      const id = await games.seed("ONGOING");
      await games.session(id, 0);
      await games.session(id, 50);
      expect(await games.status(id)).toBe("ONGOING");

      const { body } = await send("get", `/games/entries/${id}/sessions`);
      for (const session of body.items)
        await send("delete", `/games/sessions/${session.id}`).expect(204);
      expect(await games.status(id)).toBe("ONGOING");
    });

    it("can't be paused, but is finished, dropped and taken up again", async () => {
      const id = await games.seed("ONGOING", [3]);
      await games.change(id, "PAUSED").expect(409);

      for (const to of ["COMPLETED", "ONGOING", "DROPPED", "ONGOING"]) {
        await games.change(id, to).expect(200);
        expect(await games.status(id)).toBe(to);
      }
    });

    it("has no time left to play, where a paused one keeps its own", async () => {
      const pile = async () =>
        (await send("get", "/games/pile").expect(200)).body.entries;
      const before = await pile();
      await games.seed("ONGOING");
      expect(await pile()).toBe(before);
      await games.seed("PAUSED");
      expect(await pile()).toBe(before + 1);
    });
  });

  it("keeps the status and the cycle together, whatever the order", async () => {
    let x = 20270102;

    const pick = <T>(of: readonly T[]): T => {
      x = (x * 1103515245 + 12345) % 2147483648;
      return of[Math.floor((x / 2147483648) * of.length)];
    };

    const games = domain("games");

    for (let run = 0; run < 12; run++) {
      const id = await games.seed("BACKLOG");
      const log: string[] = [];

      for (let step = 0; step < 12; step++) {
        const before = await games.status(id);
        const act = pick(["status", "status", "play", "remove"] as const);

        if (act === "status") {
          const to = pick([
            "BACKLOG",
            "PLAYING",
            "ONGOING",
            "PAUSED",
            "COMPLETED",
            "DROPPED",
          ]);
          const refused =
            to === "PAUSED" && ["ONGOING", "COMPLETED"].includes(before);
          log.push(to);
          await games.change(id, to).expect(refused ? 409 : 200);
          expect(await games.status(id), log.join(" > ")).toBe(
            refused ? before : to,
          );
        } else if (act === "play") {
          const days = pick([0, 15, 90]);
          log.push(`play ${days}`);
          await games.session(id, days);
        } else {
          const { body } = await send("get", `/games/entries/${id}/sessions`);
          if (body.items.length === 0) continue;
          log.push("remove");
          await send(
            "delete",
            `/games/sessions/${pick(body.items as { id: string }[]).id}`,
          ).expect(204);
        }

        const entry = await prisma.gameEntry.findUniqueOrThrow({
          where: { id },
          include: { playthroughs: { orderBy: { number: "desc" } } },
        });
        const cycle = entry.playthroughs[0]?.status;
        const underWay = ["PLAYING", "ONGOING", "PAUSED"].includes(
          entry.status,
        );
        expect([entry.status, underWay ? cycle : "-"], log.join(" > ")).toEqual(
          [entry.status, underWay ? "ACTIVE" : "-"],
        );
      }
    }
  });
});
