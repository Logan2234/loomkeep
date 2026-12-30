import type { WorkDomain } from "@loomkeep/shared/catalog";
import type {
  ListItemTargetType,
  MessageWorkKind,
} from "@loomkeep/shared/contracts";
import { parseWorkPath } from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import { BookItemService } from "../books/book-item.service";
import { GameItemService } from "../games/game-item.service";
import { MediaItemService } from "../media/media-item.service";
import { MusicItemService } from "../music/music-item.service";
import { podcastCoverUrl } from "../podcasts/podcast-cover.util";
import { PodcastItemService } from "../podcasts/podcast-item.service";

/** A work named by its page, cached like a tracked one. */
export interface CachedWork {
  targetType: ListItemTargetType;
  targetId: string;
  kind: MessageWorkKind;
  title: string;
  imageUrl: string | null;
  href: string;
  year: number | null;
  isAdult: boolean;
}

const TARGET_TYPE = {
  GAMES: "GAME",
  BOOKS: "BOOK",
  MUSIC: "MUSIC",
  PODCASTS: "PODCAST",
} as const satisfies Partial<Record<WorkDomain, ListItemTargetType>>;

/**
 * A work page's path (`/app/games/11737`) made into a real row: the work is
 * cached through its domain's `upsertFromSource`, which a message card or a
 * list item can then point at — without the viewer tracking it.
 */
@Injectable()
export class WorkPageService {
  constructor(
    private readonly media: MediaItemService,
    private readonly games: GameItemService,
    private readonly books: BookItemService,
    private readonly music: MusicItemService,
    private readonly podcasts: PodcastItemService,
  ) {}

  /** Null for a path that names no work; throws when the catalogue fails. */
  async cache(href: string): Promise<CachedWork | null> {
    const page = parseWorkPath(href);
    if (!page) return null;

    if (page.domain === "MEDIA") {
      const item = await this.media.upsertFromSource(
        "TMDB",
        page.sourceId,
        page.type,
      );
      return {
        targetType: "MEDIA",
        targetId: item.id,
        kind: item.type,
        title: item.title,
        imageUrl: item.coverUrl,
        href,
        year: item.releaseDate?.getUTCFullYear() ?? null,
        isAdult: item.isAdult,
      };
    }

    const { domain, sourceId } = page;
    const item =
      domain === "GAMES"
        ? await this.games.upsertFromSource("IGDB", sourceId)
        : domain === "BOOKS"
          ? await this.books.upsertFromSource("OPEN_LIBRARY", sourceId)
          : domain === "MUSIC"
            ? await this.music.upsertFromSource("MUSICBRAINZ", sourceId)
            : await this.podcasts.upsertFromSource("PODCAST_INDEX", sourceId);

    const targetType = TARGET_TYPE[domain];
    return {
      targetType,
      targetId: item.id,
      kind: targetType,
      title: item.title,
      imageUrl:
        domain === "PODCASTS" ? podcastCoverUrl(item.coverUrl) : item.coverUrl,
      href,
      year:
        "releaseDate" in item
          ? (item.releaseDate?.getUTCFullYear() ?? null)
          : null,
      isAdult: "isAdult" in item && item.isAdult,
    };
  }
}
