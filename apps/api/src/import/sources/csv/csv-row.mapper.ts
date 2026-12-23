import { LIST_LIMITS } from "@loomkeep/shared/contracts";
import type { MediaType } from "@loomkeep/shared/enums";
import { Domain, GameStatus, MusicStatus } from "@loomkeep/shared/enums";
import type { ImportItemContext } from "../../dto/import-item-context-response.dto";
import type { ImportMatchResponseDto } from "../../dto/import-match-response.dto";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type { ImportPlanResponseDto } from "../../dto/import-plan-response.dto";
import type { ImportReportTileResponseDto } from "../../dto/import-report-tile-response.dto";
import type { CommitDecisions, ProgressReporter } from "../../import-source";
import type {
  ImportMovie,
  ImportShow,
  ParsedImport,
} from "../../media-import-model";
import { type ParsedCsvBookRow } from "../books/book-csv.source";
import { movieKey, showKey } from "../media/media-import.source";
import { type CsvKind, type CsvRow } from "./csv.parser";

/** Each part of the file goes to its domain's importer under a key prefix. */
export const PREFIX = {
  media: "m|",
  book: "b|",
  game: "g|",
  album: "a|",
} as const;

export type Part = keyof typeof PREFIX;

export const DOMAIN_OF: Record<CsvKind, Domain> = {
  movie: Domain.MEDIA,
  series: Domain.MEDIA,
  anime: Domain.MEDIA,
  game: Domain.GAMES,
  book: Domain.BOOKS,
  album: Domain.MUSIC,
};

/** The plan's sections, one per kind of work, in this order. */
export const GROUPS = ["movies", "series", "games", "books", "albums"] as const;

/** A row with its position among the rows of its part. */
export interface Indexed {
  row: CsvRow;
  index: number;
}

export function partOf(kind: CsvKind): Part {
  return kind === "book"
    ? "book"
    : kind === "game"
      ? "game"
      : kind === "album"
        ? "album"
        : "media";
}

export function partition(rows: CsvRow[]): Record<Part, Indexed[]> {
  const parts: Record<Part, Indexed[]> = {
    media: [],
    book: [],
    game: [],
    album: [],
  };

  for (const row of rows) {
    const part = parts[partOf(row.kind)];
    part.push({ row, index: part.length });
  }

  return parts;
}

/** The row's key in the plan, as its part's importer keys it. */
export function keyOf(part: Part, { row, index }: Indexed): string {
  if (part === "book") return `${PREFIX.book}b${index}`;

  if (part === "media") {
    return (
      PREFIX.media +
      (row.kind === "movie" ? movieKey(toMovie(row)) : showKey(toShow(row)))
    );
  }

  return `${PREFIX[part]}${index}`;
}

export function toParsedImport(rows: Indexed[]): ParsedImport {
  return {
    source: "csv",
    movies: rows
      .filter(({ row }) => row.kind === "movie")
      .map(({ row }) => toMovie(row)),
    shows: rows
      .filter(({ row }) => row.kind !== "movie")
      .map(({ row }) => toShow(row)),
  };
}

function toMovie(row: CsvRow): ImportMovie {
  const watched = row.status === "completed";
  return {
    title: row.title,
    year: row.year,
    watched,
    status:
      row.status === "in_progress"
        ? "WATCHING"
        : row.status === "dropped"
          ? "DROPPED"
          : undefined,
    watchedAt: watched ? toDate(row.finishedAt ?? row.startedAt) : null,
    rewatchedAt: [],
    rating: row.rating,
    notes: row.privateNote,
    review: row.review,
    externalIds: {
      ...(row.tmdbId && { tmdb: row.tmdbId }),
      ...(row.imdbId && { imdb: row.imdbId }),
    },
  };
}

function toShow(row: CsvRow): ImportShow {
  return {
    title: row.title,
    externalIds: {
      ...(row.tmdbId && { tmdb: row.tmdbId }),
      ...(row.imdbId && { imdb: row.imdbId }),
    },
    // No progress column: "in progress" is followed with nothing watched,
    // "completed" is every aired episode.
    episodes: [],
    status: SERIES_STATUS[row.status],
    watchAllAired: row.status === "completed",
    rating: row.rating,
    review: row.review,
    startedAt: toDate(row.startedAt),
    finishedAt: toDate(row.finishedAt),
    notes: row.privateNote,
  };
}

export function toBookRow({ row }: Indexed): ParsedCsvBookRow {
  return {
    title: row.title,
    authors: row.creator ? [row.creator] : [],
    isbn: row.isbn,
    status: BOOK_STATUS[row.status],
    rating: row.rating,
    notes: row.privateNote,
    review: row.review,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    ownershipStatus: "NONE",
    readCount: row.status === "completed" ? 1 : 0,
  };
}

const SERIES_STATUS = {
  planned: "PLANNED",
  in_progress: "WATCHING",
  completed: "COMPLETED",
  dropped: "DROPPED",
} as const;

const BOOK_STATUS = {
  planned: "TO_READ",
  in_progress: "READING",
  completed: "READ",
  dropped: "DROPPED",
} as const;

export const MUSIC_STATUS = {
  planned: MusicStatus.TO_LISTEN,
  in_progress: MusicStatus.LISTENING,
  completed: MusicStatus.LISTENED,
  dropped: MusicStatus.DROPPED,
} as const;

export const GAME_STATUS = {
  planned: GameStatus.BACKLOG,
  in_progress: GameStatus.PLAYING,
  completed: GameStatus.COMPLETED,
  dropped: GameStatus.DROPPED,
} as const;

export function toDate(iso: string | null): Date | null {
  return iso ? new Date(iso) : null;
}

export function listTitle(row: CsvRow): string {
  return row.list?.trim().slice(0, LIST_LIMITS.title) ?? "";
}

export function planItem({
  key,
  row,
  domain,
  match,
  apiError,
}: {
  key: string;
  row: CsvRow;
  domain: Domain;
  match: ImportMatchResponseDto | null;
  apiError: boolean;
}): ImportPlanItemResponseDto {
  return {
    key,
    title: match?.title ?? row.title,
    sourceTitle: row.title,
    context: rowContext(row),
    coverUrl: match?.coverUrl ?? null,
    match,
    include: match !== null,
    alreadyInLibrary: false,
    defaultStatus: null,
    searchDomain: domain,
    ...(apiError && { apiError }),
  };
}

/** An item of a part's plan, keyed for the whole file. */
export function prefixed(
  plan: ImportPlanResponseDto | null,
  prefix: string,
): ImportPlanItemResponseDto[] {
  return (plan?.groups ?? []).flatMap((group) =>
    group.items.map((item) => ({
      ...item,
      key: prefix + item.key,
      // The file states each row's status: no per-item picker.
      defaultStatus: null,
    })),
  );
}

export function searchable(
  item: ImportPlanItemResponseDto,
  domain: Domain,
  mediaType?: MediaType,
): ImportPlanItemResponseDto {
  return {
    ...item,
    searchDomain: domain,
    ...(mediaType && { searchMediaType: mediaType }),
  };
}

/** A film's manual search looks among films; a series' among every show. */
export function mediaSearchType(
  item: ImportPlanItemResponseDto,
): MediaType | undefined {
  return item.context.kind === "movie" ? "MOVIE" : undefined;
}

export function rowContext(row: CsvRow): ImportItemContext {
  return {
    kind: "row",
    year: row.year,
    status: row.status,
    rating: row.rating,
  };
}

/** A book item's position among the book rows, from its key `b|b{index}`. */
export function bookIndex(item: ImportPlanItemResponseDto): number {
  return Number(item.key.slice(`${PREFIX.book}b`.length));
}

export function groupOf(
  item: ImportPlanItemResponseDto,
): (typeof GROUPS)[number] {
  if (item.key.startsWith(PREFIX.book)) return "books";
  if (item.key.startsWith(PREFIX.game)) return "games";
  if (item.key.startsWith(PREFIX.album)) return "albums";
  return item.context.kind === "movie" ? "movies" : "series";
}

/** A part's own plan, back under its importer's keys. */
export function unprefixedPlan(
  plan: ImportPlanResponseDto,
  prefix: string,
): ImportPlanResponseDto {
  return {
    ...plan,
    groups: plan.groups.map((group) => ({
      ...group,
      items: group.items
        .filter((item) => item.key.startsWith(prefix))
        .map((item) => ({ ...item, key: item.key.slice(prefix.length) })),
    })),
  };
}

export function unprefixedDecisions(
  decisions: CommitDecisions,
  prefix: string,
): CommitDecisions {
  const strip = (key: string) =>
    key.startsWith(prefix) ? key.slice(prefix.length) : null;
  const include = new Set<string>();

  for (const key of decisions.include) {
    const own = strip(key);
    if (own !== null) include.add(own);
  }

  const overrides = new Map(
    [...decisions.overrides].flatMap(([key, override]) => {
      const own = strip(key);
      return own === null ? [] : [[own, override] as const];
    }),
  );
  return { include, statuses: new Map(), overrides, overwrite: false };
}

/** Every kept key's write target: a manual match wins over the plan's. */
export function indexMatches(
  plan: ImportPlanResponseDto,
  decisions: CommitDecisions,
): Map<string, ImportMatchResponseDto> {
  const byKey = new Map<string, ImportMatchResponseDto>();

  for (const group of plan.groups) {
    for (const item of group.items) {
      if (!decisions.include.has(item.key)) continue;
      const override = decisions.overrides.get(item.key);
      const match = override
        ? {
            source: override.source,
            sourceId: override.sourceId,
            title: item.title,
            year: null,
            coverUrl: null,
            ...(override.type && { type: override.type }),
          }
        : item.match;
      if (match) byKey.set(item.key, match);
    }
  }

  return byKey;
}

export function addTile(
  tiles: ImportReportTileResponseDto[],
  id: ImportReportTileResponseDto["id"],
  value: number,
): void {
  const tile = tiles.find((t) => t.id === id);
  if (tile) tile.value += value;
  else tiles.push({ id, value });
}

/**
 * One progress bar over several importers that each set their own total:
 * every share's total adds to the bar's, so it never runs backwards.
 */
export function sharedProgress(
  progress: ProgressReporter,
): () => ProgressReporter {
  const totals: number[] = [];

  return () => {
    const slot = totals.push(0) - 1;
    return {
      setTotal(total) {
        totals[slot] = total;
        progress.setTotal(totals.reduce((sum, n) => sum + n, 0));
      },
      tick: () => progress.tick(),
    };
  };
}
