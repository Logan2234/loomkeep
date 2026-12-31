import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import sharp from "sharp";
import { createLimiter } from "../common/concurrency.util";
import { ExpiringCache } from "../common/expiring-cache.util";
import { identifyingUserAgent } from "../common/http.util";
import { downloadPublicFile } from "../common/public-download.util";

/** The largest a cover shows, on a dense screen. */
const COVER_SIZE = 600;
const MAX_COVER_BYTES = 15 * 1024 * 1024;
// Apple asks for up to 3000 × 3000; some feeds go past it.
const MAX_COVER_PIXELS = 40_000_000;
const DOWNLOAD_TIMEOUT_MS = 10_000;
/** A library page asks for dozens at once, each a few megabytes once decoded. */
const MAX_AT_ONCE = 6;

/** Long enough for a page and its reloads not to wait on a dead host each time. */
const FAILURE_KEPT_MS = 15 * 60 * 1000;

const KEPT_MS = 24 * 60 * 60 * 1000;
/** About 50 KB each. */
const MAX_KEPT = 1000;

// Not SVG: it is a document, which can name others to load.
const FORMATS = new Set(["jpeg", "png", "webp", "gif", "heif"]);

/** Podcasts' covers, fetched from their feeds and drawn again at our size. */
@Injectable()
export class PodcastCoverService {
  constructor(private readonly config: ConfigService) {}

  private readonly logger = new Logger(PodcastCoverService.name);
  private readonly covers = new ExpiringCache<Buffer>(KEPT_MS, MAX_KEPT);
  private readonly failed = new ExpiringCache<true>(FAILURE_KEPT_MS, MAX_KEPT);
  private readonly limited = createLimiter(MAX_AT_ONCE);

  /** A JPEG, which every mail client and widget reads; null when the feed's can't be had. */
  async getCover(feedUrl: string): Promise<Buffer | null> {
    if (this.failed.get(feedUrl)) return null;

    try {
      return await this.covers.getOrLoad(feedUrl, () =>
        this.limited(() => this.fetchCover(feedUrl)),
      );
    } catch (err) {
      this.failed.set(feedUrl, true);
      this.logger.warn(
        `No cover from ${URL.parse(feedUrl)?.hostname}: ${(err as Error).message}`,
      );
      return null;
    }
  }

  private async fetchCover(feedUrl: string): Promise<Buffer> {
    const file = await downloadPublicFile(feedUrl, {
      maxBytes: MAX_COVER_BYTES,
      timeoutMs: DOWNLOAD_TIMEOUT_MS,
      userAgent: identifyingUserAgent(
        this.config.get<string>("API_CONTACT") || undefined,
      ),
    });
    return toCover(file);
  }
}

/**
 * Drawn again rather than passed on: whatever a feed serves, what leaves here
 * is a picture of ours.
 */
export async function toCover(file: Buffer): Promise<Buffer> {
  const image = sharp(file, { limitInputPixels: MAX_COVER_PIXELS });
  const { format } = await image.metadata();
  if (!format || !FORMATS.has(format)) throw new Error("Not a picture");

  return image
    .rotate()
    .resize({
      width: COVER_SIZE,
      height: COVER_SIZE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}
