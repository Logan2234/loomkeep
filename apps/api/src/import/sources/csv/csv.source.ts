import {
  LIST_LIMITS,
  REVIEW_TEXT_MAX_LENGTH,
  type ListItemTargetType,
} from "@loomkeep/shared/contracts";
import type {
  BookSource,
  CatalogSource,
  GameSource,
  MediaType,
  MusicSource,
} from "@loomkeep/shared/enums";
import {
  Domain,
  GameStatus,
  ListKind,
  MusicStatus,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { BookItemService } from "../../../books/book-item.service";
import { mapWithConcurrency } from "../../../common/concurrency.util";
import { GameEntryImportWriter } from "../../../games/game-entry-import.writer";
import { GameItemService } from "../../../games/game-item.service";
import { isGameItemUpcoming } from "../../../games/game-release.util";
import { IgdbProvider } from "../../../games/providers/igdb.provider";
import { ListService } from "../../../lists/list.service";
import { MediaItemService } from "../../../media/media-item.service";
import { TmdbProvider } from "../../../media/providers/tmdb.provider";
import { MusicEntryImportWriter } from "../../../music/music-entry-import.writer";
import { MusicItemService } from "../../../music/music-item.service";
import { isAlbumUpcoming } from "../../../music/music-release.util";
import { PrismaService } from "../../../prisma/prisma.service";
import { ReviewService } from "../../../reviews/review.service";
import { AgeGateService } from "../../../users/age-gate.service";
import { DomainGateService } from "../../../users/domain-gate.service";
import type { ImportItemContext } from "../../dto/import-item-context-response.dto";
import type { ImportMatchResponseDto } from "../../dto/import-match-response.dto";
import type { ImportPlanItemResponseDto } from "../../dto/import-plan-item-response.dto";
import type {
  ImportPlanListResponseDto,
  ImportPlanResponseDto,
} from "../../dto/import-plan-response.dto";
import type { ImportReportResponseDto } from "../../dto/import-report-response.dto";
import type { ImportReportTileResponseDto } from "../../dto/import-report-tile-response.dto";
import type {
  CommitDecisions,
  ImportReq,
  ProgressReporter,
} from "../../import-source";
import type {
  ImportMovie,
  ImportShow,
  ParsedImport,
} from "../../media-import-model";
import { isUnreleasedError } from "../../unreleased.util";
import { BookCsvSource, type ParsedCsvBookRow } from "../books/book-csv.source";
import {
  MediaImportSource,
  movieKey,
  showKey,
} from "../media/media-import.source";
import { MediaMatchResolver, toMatch } from "../media/media-match-resolver";
import { parseImportCsv, type CsvKind, type CsvRow } from "./csv.parser";

const RESOLVE_CONCURRENCY = 5;

/** Each part of the file goes to its domain's importer under a key prefix. */
const PREFIX = { media: "m|", book: "b|", game: "g|", album: "a|" } as const;
type Part = keyof typeof PREFIX;

const DOMAIN_OF: Record<CsvKind, Domain> = {
  movie: Domain.MEDIA,
  series: Domain.MEDIA,
  anime: Domain.MEDIA,
  game: Domain.GAMES,
  book: Domain.BOOKS,
  album: Domain.MUSIC,
};

/** The plan's sections, one per kind of work, in this order. */
const GROUPS = ["movies", "series", "games", "books", "albums"] as const;

/** Films and series go through the media importers' own resolve and write. */
class CsvMediaPart extends MediaImportSource<ParsedImport> {
  readonly id = "csv";
  parseInput(): never {
    throw new Error("The CSV source parses its own file");
  }
}

/** Books go through the CSV book importers' own resolve and write. */
class CsvBookPart extends BookCsvSource<ParsedCsvBookRow> {
  readonly id = "csv";
  protected parseCsv(): never {
    throw new Error("The CSV source parses its own file");
  }
}

/**
 * Loomkeep's own CSV (INT-02): one file of films, series, anime, games,
 * books and albums, `type` telling them apart. Films, series and books are
 * handed to their domain's importer, so they resolve and write exactly as a
 * Letterboxd or Goodreads row would; games and albums, which no file import
 * covered before, are resolved and written here.
 *
 * Never overwrites: one file spanning four libraries must not empty them.
 */
@Injectable()
export class CsvImportSource implements ImportReq<CsvRow[]> {
  private readonly logger = new Logger(CsvImportSource.name);
  readonly id = "csv";
  readonly searchDomain = Domain.MEDIA;
  readonly supportsOverwrite = false;

  private readonly media: CsvMediaPart;
  private readonly books: CsvBookPart;
  private readonly gameWriter: GameEntryImportWriter;
  private readonly musicWriter: MusicEntryImportWriter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaItems: MediaItemService,
    matchResolver: MediaMatchResolver,
    private readonly bookItems: BookItemService,
    private readonly gameItems: GameItemService,
    private readonly igdb: IgdbProvider,
    private readonly tmdb: TmdbProvider,
    private readonly musicItems: MusicItemService,
    private readonly reviews: ReviewService,
    private readonly lists: ListService,
    private readonly ageGate: AgeGateService,
    private readonly domainGate: DomainGateService,
  ) {
    this.media = new CsvMediaPart(prisma, mediaItems, matchResolver, reviews);
    this.books = new CsvBookPart(prisma, bookItems, ageGate, reviews);
    this.gameWriter = new GameEntryImportWriter(prisma);
    this.musicWriter = new MusicEntryImportWriter(prisma);
  }

  parseInput(input: string): CsvRow[] {
    return parseImportCsv(input);
  }

  async buildPlan(
    userId: string,
    rows: CsvRow[],
    progress: ProgressReporter,
  ): Promise<ImportPlanResponseDto> {
    const enabled = await this.domainGate.getEnabledDomains(userId);
    const kept = rows.filter((row) => enabled.includes(DOMAIN_OF[row.kind]));
    const parts = partition(kept);
    const shares = sharedProgress(progress);

    const [mediaPlan, bookPlan, games, albums] = await Promise.all([
      parts.media.length ? this.planMedia(userId, parts.media, shares()) : null,
      parts.book.length
        ? this.books.buildPlan(userId, parts.book.map(toBookRow), shares())
        : null,
      this.planGames(userId, parts.game, shares()),
      this.planAlbums(parts.album, shares()),
    ]);

    const items = [
      ...prefixed(mediaPlan, PREFIX.media).map((item) =>
        searchable(item, Domain.MEDIA, mediaSearchType(item)),
      ),
      ...prefixed(bookPlan, PREFIX.book).map((item) =>
        searchable(
          // Its book context knows the rating only; the row says more.
          { ...item, context: rowContext(parts.book[bookIndex(item)].row) },
          Domain.BOOKS,
        ),
      ),
      ...games,
      ...albums,
    ];
    const matched = items.filter((item) => item.match !== null).length;
    // Rows of a domain the user has turned off are left out, and counted as
    // what could not be imported.
    const unresolved = items.length - matched + (rows.length - kept.length);
    const lists = await this.plannedLists(userId, kept);

    return {
      groups: GROUPS.map((id) => ({
        id,
        items: items.filter((item) => groupOf(item) === id),
      })).filter((group) => group.items.length > 0),
      counts: {
        total: rows.length,
        matched,
        unresolved,
        apiErrors: items.filter((item) => item.apiError).length,
      },
      searchDomain: Domain.MEDIA,
      ...(lists.length > 0 && { lists }),
      ...(kept.length < rows.length && {
        skippedLines: rows.length - kept.length,
      }),
    };
  }

  async commit(
    userId: string,
    rows: CsvRow[],
    plan: ImportPlanResponseDto,
    decisions: CommitDecisions,
    progress: ProgressReporter,
  ): Promise<ImportReportResponseDto> {
    const enabled = await this.domainGate.getEnabledDomains(userId);
    const parts = partition(
      rows.filter((row) => enabled.includes(DOMAIN_OF[row.kind])),
    );
    const shares = sharedProgress(progress);
    const tiles: ImportReportTileResponseDto[] = [];

    if (parts.media.length) {
      const report = await this.media.commit(
        userId,
        toParsedImport(parts.media),
        unprefixedPlan(plan, PREFIX.media),
        unprefixedDecisions(decisions, PREFIX.media),
        shares(),
      );
      tiles.push(...report.tiles);
    }

    if (parts.book.length) {
      const report = await this.books.commit(
        userId,
        parts.book.map(toBookRow),
        unprefixedPlan(plan, PREFIX.book),
        unprefixedDecisions(decisions, PREFIX.book),
        shares(),
      );
      // One tile for every book, whatever shelf: the file isn't a reading log.
      const written = report.tiles
        .filter((tile) => tile.id !== "notFound")
        .reduce((sum, tile) => sum + tile.value, 0);
      tiles.push({ id: "books", value: written });
      tiles.push(...report.tiles.filter((tile) => tile.id === "notFound"));
    }

    const matches = indexMatches(plan, decisions);
    const games = await this.writeGames(userId, parts.game, matches, shares());
    if (parts.game.length) tiles.push({ id: "games", value: games.written });
    const albums = await this.writeAlbums(
      userId,
      parts.album,
      matches,
      shares(),
    );
    if (parts.album.length) tiles.push({ id: "albums", value: albums.written });

    const failed = games.failed + albums.failed;
    if (failed > 0) addTile(tiles, "failed", failed);

    const listsCreated = await this.writeLists(userId, rows, matches, tiles);
    if (listsCreated > 0) tiles.push({ id: "lists", value: listsCreated });

    return { overwrite: false, tiles };
  }

  /**
   * The media importers find a series by its ids only, as every service
   * exports them; a hand-made row often has none, so a series or anime
   * without ids is looked up here by its exact title.
   */
  private async planMedia(
    userId: string,
    rows: Indexed[],
    progress: ProgressReporter,
  ): Promise<ImportPlanResponseDto> {
    const parsed = toParsedImport(rows);
    // toParsedImport keeps the rows' order: show i is the i-th non-film row.
    const shows = rows
      .filter(({ row }) => row.kind !== "movie")
      .map(({ row }, i) => ({ row, show: parsed.shows[i] }));
    await mapWithConcurrency(
      shows,
      RESOLVE_CONCURRENCY,
      async ({ row, show }) => {
        if (row.tmdbId || row.imdbId) return;
        show.match = await this.findShowByTitle(row).catch(() => undefined);
      },
    );
    return this.media.buildPlan(userId, parsed, progress);
  }

  private async findShowByTitle(
    row: CsvRow,
  ): Promise<ImportMatchResponseDto | null> {
    const results = await this.tmdb.search(
      row.title,
      row.kind === "anime" ? "ANIME" : "SERIES",
    );
    const title = row.title.toLowerCase();
    const same = results.filter(
      (show) =>
        show.type !== "MOVIE" &&
        (show.title.toLowerCase() === title ||
          show.originalTitle?.toLowerCase() === title),
    );
    const show =
      same.find((s) => row.year === null || s.year === row.year) ?? null;
    return show && toMatch(show);
  }

  private async planGames(
    userId: string,
    rows: Indexed[],
    progress: ProgressReporter,
  ): Promise<ImportPlanItemResponseDto[]> {
    progress.setTotal(rows.length);
    const allowAdult = await this.ageGate.allowsAdultContent(userId);

    const resolved = await mapWithConcurrency(
      rows,
      RESOLVE_CONCURRENCY,
      async ({ row, index }) => {
        const found = await this.resolveGame(row).then(
          (summary) => ({ summary, apiError: false }),
          () => ({ summary: null, apiError: true }),
        );
        progress.tick();
        return { row, index, ...found };
      },
    );

    return resolved
      .filter(({ summary }) => !summary?.isAdult || allowAdult)
      .map(({ row, index, summary, apiError }) =>
        planItem({
          key: `${PREFIX.game}${index}`,
          row,
          domain: Domain.GAMES,
          match: summary && {
            source: summary.source,
            sourceId: summary.sourceId,
            title: summary.title,
            year: summary.year,
            coverUrl: summary.coverUrl,
          },
          apiError,
        }),
      );
  }

  /** By its IGDB id, else the search's best hit of the row's year. */
  private async resolveGame(row: CsvRow) {
    if (row.igdbId) {
      const [details] = await this.igdb.getDetailsByIds([row.igdbId]);
      return details?.summary ?? null;
    }

    const results = await this.igdb.search(row.title);
    return (
      results.find((game) => row.year === null || game.year === row.year) ??
      null
    );
  }

  private async planAlbums(
    rows: Indexed[],
    progress: ProgressReporter,
  ): Promise<ImportPlanItemResponseDto[]> {
    progress.setTotal(rows.length);

    return mapWithConcurrency(
      rows,
      RESOLVE_CONCURRENCY,
      async ({ row, index }) => {
        const found = await this.resolveAlbum(row).then(
          (summary) => ({ summary, apiError: false }),
          () => ({ summary: null, apiError: true }),
        );
        progress.tick();
        return planItem({
          key: `${PREFIX.album}${index}`,
          row,
          domain: Domain.MUSIC,
          match: found.summary && {
            source: found.summary.source,
            sourceId: found.summary.sourceId,
            title: found.summary.title,
            year: found.summary.year,
            coverUrl: found.summary.coverUrl,
          },
          apiError: found.apiError,
        });
      },
    );
  }

  /** By its MusicBrainz release group, else a search on title and artist. */
  private async resolveAlbum(row: CsvRow) {
    if (row.musicbrainzId) {
      const details = await this.musicItems
        .providerFor()
        .getDetails(row.musicbrainzId);
      return details.summary;
    }

    const results = await this.musicItems.search(
      [row.title, row.creator].filter(Boolean).join(" "),
    );
    return (
      results.find((album) => row.year === null || album.year === row.year) ??
      null
    );
  }

  private async writeGames(
    userId: string,
    rows: Indexed[],
    matches: Map<string, ImportMatchResponseDto>,
    progress: ProgressReporter,
  ): Promise<{ written: number; failed: number }> {
    const allowAdult = await this.ageGate.allowsAdultContent(userId);
    return this.writeEach(
      rows,
      PREFIX.game,
      matches,
      progress,
      async (row, match) => {
        const item = await this.gameItems.upsertFromSource(
          match.source as GameSource,
          match.sourceId,
        );
        // Guard the commit too: the client sends its own list of ids.
        if (item.isAdult && !allowAdult) return false;
        // Not out yet, it can only wait on the pile, without dates (as films).
        const upcoming = isGameItemUpcoming(item);
        await this.gameWriter.addGame(userId, item.id, {
          status: upcoming ? GameStatus.BACKLOG : GAME_STATUS[row.status],
          favorite: false,
          notes: row.privateNote,
          startedAt: upcoming ? null : toDate(row.startedAt),
          finishedAt: upcoming ? null : toDate(row.finishedAt),
        });
        await this.writeRating(userId, WorkTargetType.GAME, item.id, row);
        return true;
      },
    );
  }

  private async writeAlbums(
    userId: string,
    rows: Indexed[],
    matches: Map<string, ImportMatchResponseDto>,
    progress: ProgressReporter,
  ): Promise<{ written: number; failed: number }> {
    return this.writeEach(
      rows,
      PREFIX.album,
      matches,
      progress,
      async (row, match) => {
        const item = await this.musicItems.upsertFromSource(
          match.source as MusicSource,
          match.sourceId,
        );
        const upcoming = isAlbumUpcoming(item);
        await this.musicWriter.addAlbum(userId, item.id, {
          status: upcoming ? MusicStatus.TO_LISTEN : MUSIC_STATUS[row.status],
          notes: row.privateNote,
          startedAt: upcoming ? null : toDate(row.startedAt),
          finishedAt: upcoming ? null : toDate(row.finishedAt),
        });
        await this.writeRating(userId, WorkTargetType.MUSIC, item.id, row);
        return true;
      },
    );
  }

  /**
   * Writes each kept row with its match. One the catalogue or the database
   * refuses is counted and skipped: the rest of the file still goes in.
   */
  private async writeEach(
    rows: Indexed[],
    prefix: string,
    matches: Map<string, ImportMatchResponseDto>,
    progress: ProgressReporter,
    write: (row: CsvRow, match: ImportMatchResponseDto) => Promise<boolean>,
  ): Promise<{ written: number; failed: number }> {
    const kept = rows.filter(({ index }) => matches.has(`${prefix}${index}`));
    progress.setTotal(kept.length);
    let written = 0;
    let failed = 0;

    for (const { row, index } of kept) {
      const match = matches.get(`${prefix}${index}`);

      try {
        if (match && (await write(row, match))) written++;
      } catch (error) {
        failed++;
        this.logger.error(
          `Failed to import "${row.title}" (line ${row.line})`,
          error,
        );
      }

      progress.tick();
    }

    return { written, failed };
  }

  /**
   * The row's rating, with its review when it has one. A rating the user
   * already gave here stays theirs; who sees the review is their default.
   */
  private async writeRating(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    row: CsvRow,
  ): Promise<void> {
    if (row.rating === null) return;

    try {
      await this.rate(userId, targetType, targetId, row.rating, row.review);
    } catch (error) {
      // A work not out yet refuses a rating: the row stays, unrated.
      if (!isUnreleasedError(error)) throw error;
    }
  }

  private async rate(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
    rating: number,
    review: string | null,
  ): Promise<void> {
    const existing = await this.prisma.review.findUnique({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      select: { id: true },
    });
    if (existing) return;

    if (review) {
      await this.reviews.upsert(
        userId,
        targetType,
        targetId,
        { rating, text: review.slice(0, REVIEW_TEXT_MAX_LENGTH) },
        { imported: true },
      );
      return;
    }

    await this.reviews.setRating(userId, targetType, targetId, rating, {
      imported: true,
    });
  }

  /** The lists {@link writeLists} will create, which skips a title the user has. */
  private async plannedLists(
    userId: string,
    rows: CsvRow[],
  ): Promise<ImportPlanListResponseDto[]> {
    const counts = new Map<string, number>();

    for (const row of rows) {
      const title = listTitle(row);
      if (title) counts.set(title, (counts.get(title) ?? 0) + 1);
    }

    if (counts.size === 0) return [];

    const taken = await this.existingListTitles(userId, [...counts.keys()]);
    return [...counts]
      .filter(([title]) => !taken.has(title))
      .map(([name, itemCount]) => ({ name, itemCount }));
  }

  /**
   * Creates the file's lists from the works written, in file order. A list
   * whose title the user already has is skipped rather than merged, as for
   * Letterboxd: a second run must not add the same works twice.
   */
  private async writeLists(
    userId: string,
    rows: CsvRow[],
    matches: Map<string, ImportMatchResponseDto>,
    tiles: ImportReportTileResponseDto[],
  ): Promise<number> {
    const byTitle = new Map<string, Indexed[]>();
    const parts = partition(rows);

    for (const part of Object.keys(PREFIX) as Part[]) {
      for (const indexed of parts[part]) {
        const title = listTitle(indexed.row);
        if (!title || !matches.has(keyOf(part, indexed))) continue;
        byTitle.set(title, [...(byTitle.get(title) ?? []), indexed]);
      }
    }

    if (byTitle.size === 0) return 0;

    const taken = await this.existingListTitles(userId, [...byTitle.keys()]);
    let created = 0;
    let overLimit = 0;

    for (const [title, members] of byTitle) {
      if (taken.has(title)) continue;
      const targets: {
        targetType: ListItemTargetType;
        targetId: string;
        note: null;
      }[] = [];

      for (const indexed of members.sort((a, b) => a.row.line - b.row.line)) {
        const target = await this.listTarget(indexed, matches).catch(
          () => null,
        );

        if (target && !targets.some((t) => t.targetId === target.targetId)) {
          targets.push({ ...target, note: null });
        }
      }

      if (targets.length === 0) continue;

      const list = await this.lists.create(userId, {
        title,
        description: null,
        kind: ListKind.COLLECTION,
      });
      overLimit += await this.lists.addImportedItems(userId, list.id, targets);
      created++;
    }

    if (overLimit > 0) addTile(tiles, "listItemsOverLimit", overLimit);
    return created;
  }

  /** The stored work a list row points at: catalogue rows are cached by now. */
  private async listTarget(
    indexed: Indexed,
    matches: Map<string, ImportMatchResponseDto>,
  ): Promise<{ targetType: ListItemTargetType; targetId: string } | null> {
    const part = partOf(indexed.row.kind);
    const match = matches.get(keyOf(part, indexed));
    if (!match) return null;

    switch (part) {
      case "media": {
        if (!match.type) return null;
        const item = await this.mediaItems.upsertFromSource(
          match.source as CatalogSource,
          match.sourceId,
          match.type,
        );
        return { targetType: WorkTargetType.MEDIA, targetId: item.id };
      }

      case "book": {
        const ref = await this.prisma.bookExternalId.findFirst({
          where: {
            source: match.source as BookSource,
            externalId: match.sourceId,
          },
          select: { bookItemId: true },
        });
        return ref
          ? { targetType: WorkTargetType.BOOK, targetId: ref.bookItemId }
          : null;
      }

      case "game": {
        const item = await this.gameItems.upsertFromSource(
          match.source as GameSource,
          match.sourceId,
        );
        return { targetType: WorkTargetType.GAME, targetId: item.id };
      }

      case "album": {
        const item = await this.musicItems.upsertFromSource(
          match.source as MusicSource,
          match.sourceId,
        );
        return { targetType: WorkTargetType.MUSIC, targetId: item.id };
      }
    }
  }

  private async existingListTitles(
    userId: string,
    titles: string[],
  ): Promise<Set<string>> {
    const existing = await this.prisma.list.findMany({
      where: { userId, title: { in: titles } },
      select: { title: true },
    });
    return new Set(existing.map(({ title }) => title));
  }
}

/** A row with its position among the rows of its part. */
interface Indexed {
  row: CsvRow;
  index: number;
}

function partOf(kind: CsvKind): Part {
  return kind === "book"
    ? "book"
    : kind === "game"
      ? "game"
      : kind === "album"
        ? "album"
        : "media";
}

function partition(rows: CsvRow[]): Record<Part, Indexed[]> {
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
function keyOf(part: Part, { row, index }: Indexed): string {
  if (part === "book") return `${PREFIX.book}b${index}`;

  if (part === "media") {
    return (
      PREFIX.media +
      (row.kind === "movie" ? movieKey(toMovie(row)) : showKey(toShow(row)))
    );
  }

  return `${PREFIX[part]}${index}`;
}

function toParsedImport(rows: Indexed[]): ParsedImport {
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

function toBookRow({ row }: Indexed): ParsedCsvBookRow {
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

const MUSIC_STATUS = {
  planned: MusicStatus.TO_LISTEN,
  in_progress: MusicStatus.LISTENING,
  completed: MusicStatus.LISTENED,
  dropped: MusicStatus.DROPPED,
} as const;

const GAME_STATUS = {
  planned: GameStatus.BACKLOG,
  in_progress: GameStatus.PLAYING,
  completed: GameStatus.COMPLETED,
  dropped: GameStatus.DROPPED,
} as const;

function toDate(iso: string | null): Date | null {
  return iso ? new Date(iso) : null;
}

function listTitle(row: CsvRow): string {
  return row.list?.trim().slice(0, LIST_LIMITS.title) ?? "";
}

function planItem({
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
function prefixed(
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

function searchable(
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
function mediaSearchType(
  item: ImportPlanItemResponseDto,
): MediaType | undefined {
  return item.context.kind === "movie" ? "MOVIE" : undefined;
}

function rowContext(row: CsvRow): ImportItemContext {
  return {
    kind: "row",
    year: row.year,
    status: row.status,
    rating: row.rating,
  };
}

/** A book item's position among the book rows, from its key `b|b{index}`. */
function bookIndex(item: ImportPlanItemResponseDto): number {
  return Number(item.key.slice(`${PREFIX.book}b`.length));
}

function groupOf(item: ImportPlanItemResponseDto): (typeof GROUPS)[number] {
  if (item.key.startsWith(PREFIX.book)) return "books";
  if (item.key.startsWith(PREFIX.game)) return "games";
  if (item.key.startsWith(PREFIX.album)) return "albums";
  return item.context.kind === "movie" ? "movies" : "series";
}

/** A part's own plan, back under its importer's keys. */
function unprefixedPlan(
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

function unprefixedDecisions(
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
function indexMatches(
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

function addTile(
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
function sharedProgress(progress: ProgressReporter): () => ProgressReporter {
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
