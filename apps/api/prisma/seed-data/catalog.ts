import {
  ExternalSource,
  MediaType,
  PrismaClient,
  ReleaseDatePrecision,
  WorkTargetType,
} from "@prisma/client";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NOW } from "./helpers";

// A snapshot of the real providers (ids, covers, episodes), so the seed needs
// neither network nor API keys and the detail pages open on the right work.
interface CatalogFile {
  media: {
    slug: string;
    type: MediaType;
    externalId: string;
    title: string;
    coverUrl: string | null;
    backdropUrl: string | null;
    overview: string | null;
    releaseDate: string | null;
    status: string;
    genres: string[];
    originCountries: string[];
    runtimeMin: number | null;
    sagaKey?: string | null;
    seasons: {
      number: number;
      title: string;
      airDate: string | null;
      coverUrl: string | null;
      episodes: {
        number: number;
        title: string;
        airDate: string | null;
        runtimeMin: number | null;
        stillUrl: string | null;
      }[];
    }[];
  }[];
  mediaSagas: SagaSnapshot[];
  games: {
    slug: string;
    externalId: string;
    title: string;
    coverUrl: string | null;
    backdropUrl: string | null;
    overview: string | null;
    releaseDate: string | null;
    genres: string[];
    platforms: string[];
    timeToBeatHastilyMin: number | null;
    timeToBeatNormallyMin: number | null;
    timeToBeatCompletelyMin: number | null;
    timeToBeatSubmissions: number | null;
    sagaKey: string | null;
  }[];
  gameSagas: SagaSnapshot[];
  books: {
    slug: string;
    externalId: string;
    title: string;
    authors: string[];
    coverUrl: string | null;
    overview: string | null;
    releaseDate: string | null;
    genres: string[];
    pageCount: number;
  }[];
  albums: {
    slug: string;
    externalId: string;
    title: string;
    artists: string[];
    coverUrl: string | null;
    releaseDate: string | null;
    genres: string[];
    albumType: string;
    trackCount: number | null;
    runtimeMin: number | null;
  }[];
}

interface SagaSnapshot {
  key: string;
  title: string;
  members: {
    sourceId: string;
    title: string;
    coverUrl: string | null;
    releaseDate: string | null;
  }[];
}

/** What every feature that points at a work needs of it. */
export interface Work {
  id: string;
  targetType: WorkTargetType;
  domain: "MEDIA" | "GAMES" | "BOOKS" | "MUSIC";
  kind: MediaType | "GAME" | "BOOK" | "MUSIC";
  title: string;
  imageUrl: string | null;
  href: string;
  year: number | null;
}

export interface Episode {
  id: string;
  airDate: Date | null;
}

export type MediaWork = Work & {
  type: MediaType;
  seasons: { id: string; number: number; episodes: Episode[] }[];
};
export type GameWork = Work & { platforms: string[] };
export type BookWork = Work & { pageCount: number };

export interface Catalog {
  media: Record<string, MediaWork>;
  games: Record<string, GameWork>;
  books: Record<string, BookWork>;
  albums: Record<string, Work>;
}

const toDate = (value: string | null) => (value ? new Date(value) : null);
const yearOf = (value: string | null) =>
  value ? Number(value.slice(0, 4)) : null;

export async function seedCatalog(prisma: PrismaClient): Promise<Catalog> {
  const file = JSON.parse(
    readFileSync(resolve(__dirname, "catalog-snapshot.json"), "utf8"),
  ) as CatalogFile;
  const catalog: Catalog = { media: {}, games: {}, books: {}, albums: {} };

  for (const item of file.media) {
    const row = await prisma.mediaItem.create({
      data: {
        type: item.type,
        canonicalSource: ExternalSource.TMDB,
        title: item.title,
        coverUrl: item.coverUrl,
        backdropUrl: item.backdropUrl,
        overview: item.overview,
        releaseDate: toDate(item.releaseDate),
        status: item.status,
        genres: item.genres,
        originCountries: item.originCountries,
        runtimeMin: item.runtimeMin,
        sagaKey: item.sagaKey,
        externalIds: {
          create: {
            source: ExternalSource.TMDB,
            externalId: item.externalId,
            type: item.type,
          },
        },
        seasons: {
          create: item.seasons.map((season) => ({
            number: season.number,
            title: season.title,
            airDate: toDate(season.airDate),
            coverUrl: season.coverUrl,
            episodes: {
              create: season.episodes.map((episode) => ({
                number: episode.number,
                title: episode.title,
                airDate: toDate(episode.airDate),
                runtimeMin: episode.runtimeMin,
                stillUrl: episode.stillUrl,
              })),
            },
          })),
        },
      },
      include: {
        seasons: {
          orderBy: { number: "asc" },
          include: { episodes: { orderBy: { number: "asc" } } },
        },
      },
    });
    catalog.media[item.slug] = {
      id: row.id,
      targetType: WorkTargetType.MEDIA,
      domain: "MEDIA",
      kind: item.type,
      type: item.type,
      title: item.title,
      imageUrl: item.coverUrl,
      href: `/app/media/${item.type.toLowerCase()}/${item.externalId}`,
      year: yearOf(item.releaseDate),
      seasons: row.seasons,
    };
  }

  for (const item of file.games) {
    const { slug, externalId, releaseDate, ...fields } = item;
    const row = await prisma.gameItem.create({
      data: {
        ...fields,
        canonicalSource: ExternalSource.IGDB,
        releaseDate: toDate(releaseDate),
        releaseDatePrecision: ReleaseDatePrecision.DAY,
        externalIds: { create: { source: ExternalSource.IGDB, externalId } },
      },
    });
    catalog.games[slug] = {
      id: row.id,
      targetType: WorkTargetType.GAME,
      domain: "GAMES",
      kind: "GAME",
      title: item.title,
      imageUrl: item.coverUrl,
      href: `/app/games/${externalId}`,
      year: yearOf(releaseDate),
      platforms: item.platforms,
    };
  }

  for (const item of file.books) {
    const { slug, externalId, releaseDate, ...fields } = item;
    const row = await prisma.bookItem.create({
      data: {
        ...fields,
        canonicalSource: ExternalSource.OPEN_LIBRARY,
        releaseDate: toDate(releaseDate),
        externalIds: {
          create: { source: ExternalSource.OPEN_LIBRARY, externalId },
        },
      },
    });
    catalog.books[slug] = {
      id: row.id,
      targetType: WorkTargetType.BOOK,
      domain: "BOOKS",
      kind: "BOOK",
      title: item.title,
      imageUrl: item.coverUrl,
      href: `/app/books/${externalId}`,
      year: yearOf(releaseDate),
      pageCount: item.pageCount,
    };
  }

  for (const item of file.albums) {
    const { slug, externalId, releaseDate, ...fields } = item;
    const row = await prisma.musicItem.create({
      data: {
        ...fields,
        canonicalSource: ExternalSource.MUSICBRAINZ,
        releaseDate: toDate(releaseDate),
        externalIds: {
          create: { source: ExternalSource.MUSICBRAINZ, externalId },
        },
      },
    });
    catalog.albums[slug] = {
      id: row.id,
      targetType: WorkTargetType.MUSIC,
      domain: "MUSIC",
      kind: "MUSIC",
      title: item.title,
      imageUrl: item.coverUrl,
      href: `/app/music/${externalId}`,
      year: yearOf(releaseDate),
    };
  }

  const isUpcoming = (date: string | null) => !date || new Date(date) > NOW;

  for (const saga of file.mediaSagas) {
    await prisma.saga.create({
      data: {
        key: saga.key,
        title: saga.title,
        members: {
          create: saga.members.map((member, position) => ({
            ...member,
            position,
            source: ExternalSource.TMDB,
            type: MediaType.MOVIE,
            upcoming: isUpcoming(member.releaseDate),
          })),
        },
      },
    });
  }

  for (const saga of file.gameSagas) {
    await prisma.gameSaga.create({
      data: {
        key: saga.key,
        title: saga.title,
        members: {
          create: saga.members.map((member, position) => ({
            ...member,
            position,
            releaseDatePrecision: ReleaseDatePrecision.DAY,
            upcoming: isUpcoming(member.releaseDate),
          })),
        },
      },
    });
  }

  return catalog;
}
