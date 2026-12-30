import sharp from "sharp";
import { toCover } from "./podcast-cover.service";
import { podcastCoverUrl, readPodcastCoverToken } from "./podcast-cover.util";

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
});
