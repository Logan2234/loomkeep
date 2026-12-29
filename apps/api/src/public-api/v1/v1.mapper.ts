import type { WorkTargetType } from "@loomkeep/shared/enums";
import { workPath } from "@loomkeep/shared/rules";
import type { BookEntryResponseDto } from "../../books/dto/book-entry-response.dto";
import type { BookItemResponseDto } from "../../books/dto/book-item-response.dto";
import type { GameEntryResponseDto } from "../../games/dto/game-entry-response.dto";
import type { GameItemResponseDto } from "../../games/dto/game-item-response.dto";
import type { LibraryEntryResponseDto } from "../../media/dto/library-entry-response.dto";
import type { MediaItemResponseDto } from "../../media/dto/media-item-response.dto";
import type { MusicEntryResponseDto } from "../../music/dto/music-entry-response.dto";
import type { MusicItemResponseDto } from "../../music/dto/music-item-response.dto";
import type { PodcastEntryResponseDto } from "../../podcasts/dto/podcast-entry-response.dto";
import type { PodcastItemResponseDto } from "../../podcasts/dto/podcast-item-response.dto";
import type { EpisodeProgress } from "../../podcasts/podcast-listens.queries";
import type { ReviewTargetSummaryResponseDto } from "../../reviews/dto/review-target-summary-response.dto";
import {
  bucketizeBookStatus,
  bucketizeEntryStatus,
  bucketizeGameStatus,
  bucketizeMusicStatus,
  bucketizePodcastStatus,
} from "../../work/status-bucket.util";
import type { ApiV1LibraryEntryResponseDto } from "./dto/api-v1-library-entry-response.dto";
import type { ApiV1TargetResponseDto } from "./dto/api-v1-target-response.dto";
import type { ApiV1WorkResponseDto } from "./dto/api-v1-work-response.dto";

/** Absolute link into the web app, from its `/app/...` path. */
export function webUrl(webOrigin: string, path: string): string {
  return `${webOrigin}${path}`;
}

export function mediaWork(
  media: Pick<
    MediaItemResponseDto,
    "id" | "type" | "title" | "coverUrl" | "sourceId"
  > & {
    /** Any catalogue: the v1 work's `source` is a plain string. */
    canonicalSource: string;
  },
  webOrigin: string,
): ApiV1WorkResponseDto {
  return {
    id: media.id,
    domain: "MEDIA",
    type: media.type,
    title: media.title,
    creators: [],
    coverUrl: media.coverUrl,
    source: media.canonicalSource,
    sourceId: media.sourceId,
    url: webUrl(
      webOrigin,
      workPath({ domain: "MEDIA", type: media.type, sourceId: media.sourceId }),
    ),
  };
}

export function gameWork(
  game: Pick<GameItemResponseDto, "id" | "title" | "coverUrl" | "sourceId"> & {
    /** Any catalogue: the v1 work's `source` is a plain string. */
    canonicalSource: string;
  },
  webOrigin: string,
): ApiV1WorkResponseDto {
  return {
    id: game.id,
    domain: "GAMES",
    type: null,
    title: game.title,
    creators: [],
    coverUrl: game.coverUrl,
    source: game.canonicalSource,
    sourceId: game.sourceId,
    url: webUrl(
      webOrigin,
      workPath({ domain: "GAMES", sourceId: game.sourceId }),
    ),
  };
}

export function bookWork(
  book: Pick<
    BookItemResponseDto,
    "id" | "title" | "authors" | "coverUrl" | "sourceId"
  > & {
    /** Any catalogue: the v1 work's `source` is a plain string. */
    canonicalSource: string;
  },
  webOrigin: string,
): ApiV1WorkResponseDto {
  return {
    id: book.id,
    domain: "BOOKS",
    type: null,
    title: book.title,
    creators: book.authors,
    coverUrl: book.coverUrl,
    source: book.canonicalSource,
    sourceId: book.sourceId,
    url: webUrl(
      webOrigin,
      workPath({ domain: "BOOKS", sourceId: book.sourceId }),
    ),
  };
}

export function albumWork(
  album: Pick<
    MusicItemResponseDto,
    "id" | "title" | "artists" | "coverUrl" | "sourceId"
  > & {
    /** Any catalogue: the v1 work's `source` is a plain string. */
    canonicalSource: string;
  },
  webOrigin: string,
): ApiV1WorkResponseDto {
  return {
    id: album.id,
    domain: "MUSIC",
    type: null,
    title: album.title,
    creators: album.artists,
    coverUrl: album.coverUrl,
    source: album.canonicalSource,
    sourceId: album.sourceId,
    url: webUrl(
      webOrigin,
      workPath({ domain: "MUSIC", sourceId: album.sourceId }),
    ),
  };
}

export function podcastWork(
  podcast: Pick<
    PodcastItemResponseDto,
    "id" | "title" | "author" | "coverUrl" | "sourceId"
  > & {
    /** Any catalogue: the v1 work's `source` is a plain string. */
    canonicalSource: string;
  },
  webOrigin: string,
): ApiV1WorkResponseDto {
  return {
    id: podcast.id,
    domain: "PODCASTS",
    type: null,
    title: podcast.title,
    creators: podcast.author ? [podcast.author] : [],
    coverUrl: podcast.coverUrl,
    source: podcast.canonicalSource,
    sourceId: podcast.sourceId,
    url: webUrl(
      webOrigin,
      workPath({ domain: "PODCASTS", sourceId: podcast.sourceId }),
    ),
  };
}

/** A list item's or a review's target, from the summary the web app gets. */
export function toTarget(
  type: WorkTargetType,
  id: string,
  summary: ReviewTargetSummaryResponseDto | null,
  webOrigin: string,
): ApiV1TargetResponseDto {
  return {
    type,
    id,
    title: summary?.title ?? null,
    imageUrl: summary?.imageUrl ?? null,
    url: summary?.href ? webUrl(webOrigin, summary.href) : null,
  };
}

export function fromMediaEntry(
  entry: LibraryEntryResponseDto,
  webOrigin: string,
): ApiV1LibraryEntryResponseDto {
  return {
    ...common(entry),
    domain: "MEDIA",
    status: entry.status,
    phase: bucketizeEntryStatus(entry.status),
    progress: entry.progress && {
      current: entry.progress.watchedEpisodes,
      total: entry.progress.totalEpisodes,
      unit: "episodes",
    },
    work: mediaWork(entry.mediaItem, webOrigin),
  };
}

export function fromGameEntry(
  entry: GameEntryResponseDto,
  webOrigin: string,
): ApiV1LibraryEntryResponseDto {
  return {
    ...common(entry),
    domain: "GAMES",
    status: entry.status,
    phase: bucketizeGameStatus(entry.status),
    progress:
      entry.playtimeMinutes > 0
        ? { current: entry.playtimeMinutes, total: null, unit: "minutes" }
        : null,
    work: gameWork(entry.game, webOrigin),
  };
}

export function fromBookEntry(
  entry: BookEntryResponseDto,
  webOrigin: string,
): ApiV1LibraryEntryResponseDto {
  const book = entry.book;
  return {
    ...common(entry),
    domain: "BOOKS",
    status: entry.status,
    phase: bucketizeBookStatus(entry.status),
    progress: {
      current: entry.currentPage,
      total: entry.referencePageCount ?? book.pageCount,
      unit: "pages",
    },
    work: bookWork(book, webOrigin),
  };
}

export function fromMusicEntry(
  entry: MusicEntryResponseDto,
  webOrigin: string,
): ApiV1LibraryEntryResponseDto {
  return {
    ...common(entry),
    domain: "MUSIC",
    status: entry.status,
    phase: bucketizeMusicStatus(entry.status),
    progress: null,
    work: albumWork(entry.album, webOrigin),
  };
}

export function fromPodcastEntry(
  entry: PodcastEntryResponseDto,
  progress: EpisodeProgress | undefined,
  webOrigin: string,
): ApiV1LibraryEntryResponseDto {
  return {
    ...common(entry),
    domain: "PODCASTS",
    status: entry.status,
    phase: bucketizePodcastStatus(entry.status),
    progress: {
      current: progress?.heard ?? 0,
      total: progress?.total ?? null,
      unit: "episodes",
    },
    work: podcastWork(entry.podcast, webOrigin),
  };
}

function common(
  entry: Pick<
    LibraryEntryResponseDto,
    | "id"
    | "favorite"
    | "rating"
    | "notes"
    | "startedAt"
    | "finishedAt"
    | "createdAt"
  >,
) {
  return {
    id: entry.id,
    favorite: entry.favorite,
    rating: entry.rating,
    notes: entry.notes,
    startedAt: entry.startedAt,
    finishedAt: entry.finishedAt,
    addedAt: entry.createdAt,
  };
}
