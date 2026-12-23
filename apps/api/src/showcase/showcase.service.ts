import { Injectable, Logger } from "@nestjs/common";
import { DAY_MS } from "../common/date.util";
import { IgdbProvider } from "../games/providers/igdb.provider";
import { TmdbProvider } from "../media/providers/tmdb.provider";
import { PrismaService } from "../prisma/prisma.service";
import type { ShowcaseResponseDto } from "./showcase-response.dto";

const TTL_MS = DAY_MS;
/**
 * A source that failed (a timeout right after a deploy, a rate limit) is
 * retried this soon rather than leaving its share empty for a whole day.
 */
const RETRY_AFTER_FAILURE_MS = 10 * 60 * 1000;
/**
 * Books and albums come from the instance itself, where a cover says what its
 * users follow: only one followed this widely, so no single account shows.
 */
export const SHOWCASE_MIN_FOLLOWERS = 10;
/** Films and series, games, books, albums: room for a wall of distinct covers. */
const PER_SOURCE = [40, 20, 12, 12];

/**
 * The covers behind the sign-in page, which is open to anyone: this week's
 * trending films, series and games, plus the instance's most followed books
 * and albums. One computation a day, whoever asks.
 */
@Injectable()
export class ShowcaseService {
  private readonly logger = new Logger(ShowcaseService.name);
  private cached: {
    expiresAt: number;
    result: Promise<ShowcaseResponseDto>;
  } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tmdb: TmdbProvider,
    private readonly igdb: IgdbProvider,
  ) {}

  get(): Promise<ShowcaseResponseDto> {
    if (!this.cached || Date.now() > this.cached.expiresAt) {
      const entry = { expiresAt: Date.now() + TTL_MS };
      this.cached = Object.assign(entry, {
        result: this.collect(() => {
          entry.expiresAt = Date.now() + RETRY_AFTER_FAILURE_MS;
        }),
      });
    }

    return this.cached.result;
  }

  private async collect(
    onSourceFailed: () => void,
  ): Promise<ShowcaseResponseDto> {
    const sources = await Promise.allSettled([
      this.tmdb.trendingPosters(),
      this.igdb.popularCovers(),
      this.followedBooks(),
      this.followedAlbums(),
    ]);

    const posters = sources.flatMap((source, i) => {
      if (source.status === "fulfilled") {
        return source.value.slice(0, PER_SOURCE[i]);
      }

      // A catalog not configured on this instance just leaves its share out.
      onSourceFailed();
      this.logger.warn(
        `Showcase source ${i} skipped: ${String(source.reason)}`,
      );
      return [];
    });
    return { posters: [...new Set(posters)] };
  }

  private async followedBooks(): Promise<string[]> {
    const groups = await this.prisma.bookEntry.groupBy({
      by: ["bookItemId"],
      _count: { _all: true },
      having: { bookItemId: { _count: { gte: SHOWCASE_MIN_FOLLOWERS } } },
      orderBy: { _count: { bookItemId: "desc" } },
      take: PER_SOURCE[2],
    });
    const books = await this.prisma.bookItem.findMany({
      where: {
        id: { in: groups.map((g) => g.bookItemId) },
        isAdult: false,
        coverUrl: { not: null },
      },
      select: { coverUrl: true },
    });
    return books.flatMap((b) => (b.coverUrl ? [b.coverUrl] : []));
  }

  private async followedAlbums(): Promise<string[]> {
    const groups = await this.prisma.musicEntry.groupBy({
      by: ["musicItemId"],
      _count: { _all: true },
      having: { musicItemId: { _count: { gte: SHOWCASE_MIN_FOLLOWERS } } },
      orderBy: { _count: { musicItemId: "desc" } },
      take: PER_SOURCE[3],
    });
    const albums = await this.prisma.musicItem.findMany({
      where: {
        id: { in: groups.map((g) => g.musicItemId) },
        coverUrl: { not: null },
      },
      select: { coverUrl: true },
    });
    return albums.flatMap((a) => (a.coverUrl ? [a.coverUrl] : []));
  }
}
