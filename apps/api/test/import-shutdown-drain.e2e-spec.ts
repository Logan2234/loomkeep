import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { vi } from "vitest";
import { MyAnimeListImportSource } from "../src/import/sources/myanimelist/myanimelist.source";
import { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

/**
 * A redeploy stopping the API mid-commit: the commit has to land before
 * Prisma disconnects. Only a real `app.close()` proves the order, since it
 * depends on how Nest sequences every module's destroy hook.
 */
const MAL_EXPORT = `<?xml version="1.0" encoding="UTF-8"?>
<myanimelist>
  <myinfo><user_export_type>1</user_export_type></myinfo>
  <anime>
    <series_animedb_id>4343</series_animedb_id>
    <series_title><![CDATA[Drain Anime]]></series_title>
    <series_type>TV</series_type>
    <series_episodes>3</series_episodes>
    <my_watched_episodes>2</my_watched_episodes>
    <my_start_date>2026-01-10</my_start_date>
    <my_finish_date>0000-00-00</my_finish_date>
    <my_score>8</my_score>
    <my_storage></my_storage>
    <my_status>Watching</my_status>
    <my_comments><![CDATA[]]></my_comments>
  </anime>
</myanimelist>`;

describe("Import shutdown drain (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let cookies: string;
  let closed = false;
  const user = e2eUser("e2e-import-drain");

  async function settled(jobId: string) {
    for (let attempt = 0; attempt < 60; attempt++) {
      const res = await request(http)
        .get(`/api/import/${jobId}`)
        .set("Cookie", cookies)
        .expect(200);
      if (res.body.status !== "running") return res.body;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    throw new Error("Import job never settled");
  }

  beforeAll(async () => {
    ({ app, http } = await createE2eApp());
    const registered = await request(http)
      .post("/api/auth/register")
      .send(user)
      .expect(201);
    cookies = authCookies(registered);
    await request(http)
      .patch("/api/users/me")
      .set("Cookie", cookies)
      .send({ enabledDomains: ["MEDIA"] })
      .expect(200);
  });

  afterAll(async () => {
    if (!closed) await app.close();
  });

  it("finishes and records a running commit before the app stops", async () => {
    const started = await request(http)
      .post("/api/import/myanimelist/analyze")
      .set("Cookie", cookies)
      .send({ input: MAL_EXPORT })
      .expect(201);
    const analyzed = await settled(started.body.id);

    const source = app.get(MyAnimeListImportSource);
    const commit = source.commit.bind(source);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let entered = false;
    vi.spyOn(source, "commit").mockImplementation(async (...args) => {
      entered = true;
      await gate;
      return commit(...args);
    });

    const committed = await request(http)
      .post(`/api/import/myanimelist/${analyzed.id}/commit`)
      .set("Cookie", cookies)
      .send({
        include: analyzed.plan.groups.flatMap(
          (g: { items: { key: string }[] }) => g.items.map((i) => i.key),
        ),
      })
      .expect(201);
    await vi.waitFor(() => expect(entered).toBe(true));

    const closing = app.close();
    closed = true;
    await new Promise((resolve) => setTimeout(resolve, 100));
    release();
    await closing;

    const prisma = new PrismaService();

    try {
      await prisma.$connect();
      const run = await prisma.importRun.findUniqueOrThrow({
        where: { id: committed.body.id },
        select: { status: true, error: true },
      });
      expect(run).toEqual({ status: "SUCCESS", error: null });
    } finally {
      await prisma.$disconnect();
    }
  });
});
