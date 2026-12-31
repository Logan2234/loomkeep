import { Logger } from "@nestjs/common";
import sharp from "sharp";
import { downloadPublicFile } from "../common/public-download.util";
import { makeConfig } from "../test-utils/stubs";
import { PodcastCoverService, toCover } from "./podcast-cover.service";
import {
  podcastCoverUrl,
  readPodcastCoverToken,
  savedCoverUrl,
} from "./podcast-cover.util";

vi.mock("../common/public-download.util", () => ({
  downloadPublicFile: vi.fn().mockRejectedValue(new Error("Answered 404")),
}));

describe("podcast covers", () => {
  beforeEach(() => {
    vi.stubEnv("JWT_ACCESS_SECRET", "a".repeat(32));
    vi.stubEnv("PUBLIC_API_URL", "https://loomkeep.example/api/");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("gives the feed's address back from its own link only", () => {
    const feedUrl = "https://feeds.example/cover.jpg?size=3000";
    const url = new URL(podcastCoverUrl(feedUrl)!);
    expect(url.href).toMatch(
      /^https:\/\/loomkeep\.example\/api\/podcast-covers\?t=/,
    );

    const token = url.searchParams.get("t")!;
    expect(readPodcastCoverToken(token)).toBe(feedUrl);
    const forged = Buffer.from(
      JSON.stringify({ u: "https://elsewhere.example" }),
    ).toString("base64url");
    expect(
      readPodcastCoverToken(`${forged}.${token.split(".")[1]}`),
    ).toBeNull();
    expect(readPodcastCoverToken("nonsense")).toBeNull();
    expect(podcastCoverUrl(null)).toBeNull();
  });

  it("serves a card's cover from today's address, however it was saved", () => {
    const feedUrl = "https://feeds.example/cover.jpg";
    const served = podcastCoverUrl(feedUrl)!;
    const href = "/app/podcasts/920666";
    const misplaced = served.replace(
      "https://loomkeep.example/api",
      "http://localhost:3000/api",
    );

    for (const imageUrl of [feedUrl, served, misplaced])
      expect(savedCoverUrl({ href, imageUrl })).toBe(served);

    expect(savedCoverUrl({ href, imageUrl: null })).toBeNull();
    const film = "https://image.tmdb.org/t/p/w500/a.jpg";
    expect(savedCoverUrl({ href: "/app/movies/1", imageUrl: film })).toBe(film);
    expect(savedCoverUrl({ href: null, imageUrl: film })).toBe(film);
  });

  it("draws a feed's picture again as a JPEG at our size", async () => {
    const file = await sharp({
      create: {
        width: 1400,
        height: 1400,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    const cover = sharp(await toCover(file));
    expect(await cover.metadata()).toMatchObject({
      format: "jpeg",
      width: 600,
      height: 600,
    });
    // What was see-through is white, not black.
    expect((await cover.stats()).channels[0].min).toBeGreaterThan(250);
  });

  it("refuses what isn't a picture, and a document that draws one", async () => {
    await expect(toCover(Buffer.from("<html></html>"))).rejects.toThrow();
    await expect(
      toCover(
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
        ),
      ),
    ).rejects.toThrow("Not a picture");
  });

  it("leaves a cover that can't be had alone for a while", async () => {
    const covers = new PodcastCoverService(makeConfig({}));
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

    expect(await covers.getCover("https://feeds.example/gone.jpg")).toBeNull();
    expect(await covers.getCover("https://feeds.example/gone.jpg")).toBeNull();
    expect(downloadPublicFile).toHaveBeenCalledTimes(1);
  });
});
