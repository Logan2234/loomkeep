// Read when the app boots: the domain is off without its catalogue key.
process.env.PODCASTINDEX_API_KEY = "key";
process.env.PODCASTINDEX_API_SECRET = "secret";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { App } from "supertest/types";
import { PodcastIndexProvider } from "../src/podcasts/providers/podcast-index.provider";
import type { PrismaService } from "../src/prisma/prisma.service";
import { authCookies, createE2eApp, e2eUser } from "./e2e-app";

const GUID = "9b024349-ccf0-5f69-a609-6b82873eab3c";
const SUMMARY = {
  source: "PODCAST_INDEX" as const,
  sourceId: GUID,
  title: "Radiolab",
  author: "WNYC Studios",
  coverUrl: "https://example.org/radiolab.jpg",
};
const PATH = `/api/podcasts/podcast_index/${GUID}`;

/** A podcast from its search to its removal, against a real database. */
describe("Podcasts (e2e)", () => {
  let app: INestApplication<App>;
  let http: App;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;
  let entryId: string;

  const get = (path: string) =>
    request(http).get(path).set("Cookie", cookie).expect(200);

  beforeAll(async () => {
    ({ app, prisma } = await createE2eApp());
    http = app.getHttpServer();
    // Another run's show would already be in the catalogue cache.
    await prisma.podcastItem.deleteMany();
    const provider = app.get(PodcastIndexProvider, { strict: false });
    vi.spyOn(provider, "search").mockResolvedValue([SUMMARY]);
    vi.spyOn(provider, "getDetails").mockResolvedValue({
      summary: SUMMARY,
      externalIds: [{ source: "PODCAST_INDEX", externalId: GUID }],
      overview: "Curiosity on bended knee.",
      genres: ["Science"],
      language: "en",
      siteUrl: "https://radiolab.org/",
      latestEpisodeAt: "2026-12-18T15:00:00.000Z",
    });
    const user = e2eUser("podcasts");
    cookie = authCookies(
      await request(http).post("/api/auth/register").send(user).expect(201),
    );
    ({ id: userId } = await prisma.user.findFirstOrThrow({
      where: { email: user.email },
    }));
  });

  afterAll(async () => {
    await app.close();
  });

  it("is closed to an account that hasn't turned the domain on", async () => {
    await request(http)
      .get("/api/podcasts/search?q=radiolab")
      .set("Cookie", cookie)
      .expect(403);

    await prisma.user.update({
      where: { id: userId },
      data: { enabledDomains: ["MEDIA", "PODCASTS"] },
    });
  });

  it("previews a searched show without storing it", async () => {
    const search = await get("/api/podcasts/search?q=radiolab");
    expect(search.body.results).toEqual([SUMMARY]);

    const page = await get(PATH);
    expect(page.body).toMatchObject({
      title: "Radiolab",
      overview: "Curiosity on bended knee.",
      commentTargetId: null,
      entry: null,
    });
    expect(
      await prisma.podcastExternalId.count({ where: { externalId: GUID } }),
    ).toBe(0);
  });

  it("adds it, rates it and dates its first listen", async () => {
    const added = await request(http)
      .put("/api/podcasts")
      .set("Cookie", cookie)
      .send({ source: "PODCAST_INDEX", sourceId: GUID })
      .expect(200);
    entryId = added.body.id;
    expect(added.body).toMatchObject({ status: "TO_LISTEN", startedAt: null });

    const updated = await request(http)
      .patch(`/api/podcasts/entries/${entryId}`)
      .set("Cookie", cookie)
      .send({ status: "LISTENING", rating: 8.5, favorite: true })
      .expect(200);
    expect(updated.body).toMatchObject({
      status: "LISTENING",
      rating: 8.5,
      favorite: true,
      startedAt: expect.any(String),
      finishedAt: null,
    });
  });

  it.each(["added", "title", "author", "rating", "latest", "status"])(
    "lists it sorted by %s",
    async (sort) => {
      const list = await get(`/api/podcasts?sort=${sort}&status=LISTENING`);
      expect(list.body).toMatchObject({ total: 1, items: [{ id: entryId }] });
    },
  );

  it("finds it in the search across domains, with its status", async () => {
    const found = await get("/api/search/works?q=radiolab");
    expect(found.body.items[0]).toMatchObject({
      kind: "PODCAST",
      href: `/app/podcasts/${GUID}`,
      by: "WNYC Studios",
      status: "LISTENING",
    });
  });

  it("goes in a list like any other work", async () => {
    const list = await request(http)
      .post("/api/lists")
      .set("Cookie", cookie)
      .send({ title: "To hear", kind: "COLLECTION" })
      .expect(201);
    const { podcastItemId } = await prisma.podcastEntry.findUniqueOrThrow({
      where: { id: entryId },
    });

    await request(http)
      .post(`/api/lists/${list.body.id}/items`)
      .set("Cookie", cookie)
      .send({ targetType: "PODCAST", targetId: podcastItemId })
      .expect(201);
    await prisma.list.delete({ where: { id: list.body.id } });
  });

  it("is in both exports", async () => {
    const json = await get("/api/users/me/export");
    expect(json.body.podcasts).toEqual([
      expect.objectContaining({
        podcast: expect.objectContaining({ title: "Radiolab", sourceId: GUID }),
        status: "LISTENING",
        rating: 8.5,
      }),
    ]);
  });

  it("changes and removes in bulk what a filter shows", async () => {
    const post = (path: string, body: object) =>
      request(http).post(path).set("Cookie", cookie).send(body);

    const changed = await post("/api/podcasts/entries/bulk", {
      filters: { q: "radio" },
      favorite: false,
    });
    expect(changed.body).toMatchObject({ updated: 1 });
    expect((await get("/api/podcasts?favorite=true")).body.total).toBe(0);

    const removed = await post("/api/podcasts/entries/bulk-delete", {
      filters: { statuses: ["DROPPED"] },
    });
    expect(removed.body).toMatchObject({ updated: 0 });
    expect((await get("/api/podcasts")).body.total).toBe(1);
  });

  it("leaves the library with its rating", async () => {
    await request(http)
      .delete(`/api/podcasts/entries/${entryId}`)
      .set("Cookie", cookie)
      .expect(204);

    expect((await get("/api/podcasts")).body.total).toBe(0);
    expect(
      await prisma.review.count({ where: { userId, targetType: "PODCAST" } }),
    ).toBe(0);
  });
});
