import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus } from "@nestjs/common";
import { AppException } from "../../../common/app.exception";
import { parseCsvRows } from "../../../common/csv.util";
import { wellFormedIsbn } from "../books/csv-field.util";

/** What a row of Loomkeep's own CSV format describes. */
export type CsvKind = "movie" | "series" | "anime" | "game" | "book" | "album";

export type CsvStatus = "planned" | "in_progress" | "completed" | "dropped";

export interface CsvRow {
  /** The row's line in the file, header being line 1. */
  line: number;
  kind: CsvKind;
  title: string;
  year: number | null;
  creator: string | null;
  imdbId: string | null;
  tmdbId: string | null;
  igdbId: string | null;
  isbn: string | null;
  musicbrainzId: string | null;
  status: CsvStatus;
  /** 0–10 in half points. */
  rating: number | null;
  /** ISO dates (midnight UTC). */
  startedAt: string | null;
  finishedAt: string | null;
  privateNote: string | null;
  review: string | null;
  list: string | null;
}

const KINDS: readonly CsvKind[] = [
  "movie",
  "series",
  "anime",
  "game",
  "book",
  "album",
];
const STATUSES: readonly CsvStatus[] = [
  "planned",
  "in_progress",
  "completed",
  "dropped",
];

/** No user's library is this big; past it the file is not what it claims. */
export const CSV_MAX_ROWS = 20_000;

/**
 * Parses Loomkeep's own import CSV: one row per work, its `type` column
 * telling the domain. Written by hand or from a spreadsheet, so it is read
 * leniently (`,`, `;` or tab, a BOM, any header case) but never guessed at:
 * a value that can't be read stops the import on its line, rather than
 * leaving a work out or writing a wrong rating.
 */
export function parseImportCsv(text: string): CsvRow[] {
  const rows = parseCsvRows(text, detectDelimiter(text));
  const header = (rows[0] ?? []).map(normalizeHeader);

  for (const column of ["type", "title"]) {
    if (!header.includes(column)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ImportCsvMissingColumn,
        { column },
      );
    }
  }

  const parsed: CsvRow[] = [];

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    if (cells.every((cell) => cell.trim() === "")) continue;
    const line = i + 1;
    const record = new Map(header.map((name, c) => [name, cells[c] ?? ""]));
    parsed.push(parseRow(record, line));

    if (parsed.length > CSV_MAX_ROWS) {
      throw new Error(`More than ${CSV_MAX_ROWS} rows`);
    }
  }

  return parsed;
}

function parseRow(record: Map<string, string>, line: number): CsvRow {
  const cell = (column: string) => record.get(column)?.trim() || null;

  const kind = cell("type")?.toLowerCase() as CsvKind | undefined;

  if (!kind || !KINDS.includes(kind)) {
    throw invalid(line, "type", cell("type") ?? "");
  }

  const title = cell("title");
  if (!title) throw invalid(line, "title", "");

  const ratingText = cell("rating");
  const rating = ratingText === null ? null : parseRating(ratingText);
  if (rating === undefined) throw invalid(line, "rating", ratingText ?? "");

  const startedAt = date(cell("started_at"), line, "started_at");
  const finishedAt = date(cell("finished_at"), line, "finished_at");

  const statusText = cell("status")?.toLowerCase() ?? null;
  // Rated or finished means seen: a list exported with no status column
  // still lands as what it is.
  const status =
    statusText ??
    (rating !== null || finishedAt !== null ? "completed" : "planned");

  if (
    !STATUSES.includes(status as CsvStatus) ||
    (kind === "album" && status !== "planned" && status !== "completed")
  ) {
    throw invalid(line, "status", cell("status") ?? "");
  }

  const yearText = cell("year");
  const year = yearText === null ? null : Number(yearText);

  if (year !== null && !(Number.isInteger(year) && year > 0 && year < 10000)) {
    throw invalid(line, "year", yearText ?? "");
  }

  const isbnText = cell("isbn");
  const isbn =
    isbnText === null ? null : wellFormedIsbn(isbnText.replace(/[\s-]/g, ""));
  if (isbnText !== null && isbn === null) throw invalid(line, "isbn", isbnText);

  const imdbId = cell("imdb_id");

  if (imdbId !== null && !/^tt\d+$/.test(imdbId)) {
    throw invalid(line, "imdb_id", imdbId);
  }

  const tmdbId = numericId(cell("tmdb_id"), line, "tmdb_id");
  const igdbId = numericId(cell("igdb_id"), line, "igdb_id");
  const musicbrainzId = cell("musicbrainz_id")?.toLowerCase() ?? null;

  if (
    musicbrainzId !== null &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
      musicbrainzId,
    )
  ) {
    throw invalid(line, "musicbrainz_id", cell("musicbrainz_id") ?? "");
  }

  return {
    line,
    kind,
    title,
    year,
    creator: cell("creator"),
    imdbId,
    tmdbId,
    igdbId,
    isbn,
    musicbrainzId,
    status: status as CsvStatus,
    rating,
    startedAt,
    finishedAt,
    privateNote: cell("private_note"),
    review: cell("review"),
    list: cell("list"),
  };
}

/** The separator a spreadsheet chose: French Excel writes `;`. */
function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const counts = [",", ";", "\t"].map((d) => ({
    d,
    n: firstLine.split(d).length,
  }));
  return counts.reduce((best, c) => (c.n > best.n ? c : best)).d;
}

/** "Started at", "STARTED-AT" and "started_at" are one column. */
function normalizeHeader(name: string): string {
  return name
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

/** 0–10 in half points, a decimal comma allowed; undefined when unreadable. */
function parseRating(text: string): number | undefined {
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) &&
    value >= 0 &&
    value <= 10 &&
    Number.isInteger(value * 2)
    ? value
    : undefined;
}

function date(text: string | null, line: number, column: string) {
  if (text === null) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const value = match
    ? new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]))
    : null;

  // Date.UTC rolls 2024-02-31 over to March: the round trip catches it.
  if (!value || value.toISOString().slice(0, 10) !== text) {
    throw invalid(line, column, text);
  }

  return value.toISOString();
}

function numericId(text: string | null, line: number, column: string) {
  if (text !== null && !/^\d+$/.test(text)) throw invalid(line, column, text);
  return text;
}

function invalid(line: number, column: string, value: string): AppException {
  return new AppException(
    HttpStatus.BAD_REQUEST,
    ErrorCode.ImportCsvInvalidValue,
    { line, column, value: value.slice(0, 60) },
  );
}
