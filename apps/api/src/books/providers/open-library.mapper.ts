import { CreatorSource } from "@loomkeep/shared/contracts";
import { BookSource } from "@loomkeep/shared/enums";
import type { CreatorRefResponseDto } from "../../media/dto/creator-ref-response.dto";
import type { RatingResponseDto } from "../../media/dto/rating-response.dto";
import type { BookEditionResponseDto } from "../dto/book-edition-response.dto";
import type { BookSummaryResponseDto } from "../dto/book-summary-response.dto";
import type {
  ProviderBookDetails,
  ProviderBookSeries,
} from "./book-provider.types";
import { WHOLE_NUMBER } from "./open-library-author.mapper";
import { isAdultBySubjects } from "./open-library-maturity";
import {
  coverUrl,
  description,
  firstPositiveCover,
} from "./open-library.format";

export const OPEN_LIBRARY_API_URL = "https://openlibrary.org";

// A work's `subject` list can run to hundreds of entries (every subject any
// edition was ever tagged with); only the first few are worth showing.
const MAX_GENRES = 10;

// Past this, a "subject" is a sentence describing the book, not a genre.
const MAX_GENRE_LENGTH = 40;

/** One Solr document from `/search.json` — a *work*, not an edition. */
export interface OpenLibraryDoc {
  key: string; // "/works/OL893414W".
  title?: string;
  subtitle?: string;
  author_name?: string[];
  author_key?: string[]; // "OL79034A" — stable, unlike the display name.
  first_publish_year?: number;
  cover_i?: number; // Cover id, resolved through covers.openlibrary.org.
  number_of_pages_median?: number; // Median across the work's editions.
  publisher?: string[];
  subject?: string[];
  ratings_average?: number; // 1–5.
  ratings_count?: number;
  isbn?: string[]; // Every ISBN across every edition of the work.
  edition_count?: number;
  // Open Library's series entities ("OL326110L"), each with the work's place
  // in it, index for index: "1", "2.5" for a novella, "1-3" for an omnibus.
  series_key?: string[];
  series_name?: string[];
  series_position?: string[];
  // Present only when `editions`/`editions.*` was requested (getDetails()'s
  // DETAILS_FIELDS) — the one edition Solr's `lang=` picked, per the note on
  // DETAILS_FIELDS above.
  editions?: { docs?: OpenLibraryNestedEdition[] };
}

/**
 * The edition nested inside a `/search.json` doc via `editions.*` fields —
 * a much smaller shape than the full `/books/{OLID}.json` record fetched
 * separately for series/first-sentence/cross-reference ids (see
 * `fetchEditionDetail`). Field names are plain strings here (`language`),
 * unlike `/books/{OLID}.json`'s `languages: [{ key }]` — the two endpoints
 * don't share a schema.
 */
interface OpenLibraryNestedEdition {
  key: string; // "/books/OL31900393M".
  title?: string;
  language?: string[]; // ["fre"].
  isbn?: string[];
  ebook_access?: string; // "public" | "borrowable" | "printdisabled" | "no_ebook".
}

/** The body of `/books/{OLID}.json` — one concrete edition, in full. */
export interface OpenLibraryEditionDetail {
  key: string; // "/books/OL62190138M".
  works?: { key: string }[]; // [{ key: "/works/OL893414W" }].
  title?: string;
  covers?: number[];
  languages?: { key: string }[]; // [{ key: "/languages/eng" }].
  isbn_13?: string[];
  isbn_10?: string[];
  // This edition's own publisher/page count — unlike the work-level Solr
  // doc's `publisher`/`number_of_pages_median`, which are aggregates across
  // every edition ever catalogued (verified: Harry Potter's aggregate
  // `publisher[0]` is literally "J.K. Rowling", not a publisher).
  publishers?: string[];
  number_of_pages?: number;
  // Free-form fallback when `number_of_pages` is absent (~3% of editions;
  // e.g. "245 p.", "396 pages") — present on some editions `number_of_pages`
  // isn't.
  pagination?: string;
  series?: string[];
  // An edition-specific synopsis, when this edition has its own (e.g. a
  // French translation with its own back-cover text) — preferred over the
  // work's single, usually original-language, description when present.
  description?: string | { value?: string };
  // Either a bare string or the `{ type, value }` text object — inconsistent
  // with the plain-string form other Open Library endpoints use elsewhere.
  first_sentence?: string | { value?: string };
  identifiers?: {
    goodreads?: string[];
    librarything?: string[];
    amazon?: string[];
  };
  ocaid?: string; // Internet Archive identifier, when this edition was scanned.
}

/**
 * A work document from `/works/{id}.json`. Merged works are served as redirect
 * stubs carrying `type: /type/redirect` + `location` instead of the real body,
 * which is why the provider follows them.
 */
export interface OpenLibraryWork {
  key?: string;
  title?: string;
  subtitle?: string;
  // Either a bare string or the older `{ type, value }` text object.
  description?: string | { value?: string };
  subjects?: string[];
  covers?: number[];
  first_publish_date?: string;
  type?: { key?: string };
  location?: string;
}

/** One `/search/authors.json` result. */
export interface OpenLibraryAuthorDoc {
  key: string;
  name: string;
  work_count?: number;
  top_work?: string;
}

/** An author found by name. */
export interface OpenLibraryAuthorMatch {
  id: string;
  name: string;
  photoUrl: string;
  workCount: number;
  topWork: string | null;
}

export function toSummary(
  doc: OpenLibraryDoc,
  editionOverride?: OpenLibraryEditionDetail,
): BookSummaryResponseDto {
  return {
    source: BookSource.OPEN_LIBRARY,
    sourceId: idFromKey(doc.key) ?? doc.key,
    // A manually picked edition's own title takes priority; otherwise the
    // nested edition's title, when one was requested and found (see
    // SEARCH_FIELDS_WITH_EDITIONS/DETAILS_FIELDS) — closer to the
    // requested language than the work's single canonical title.
    title:
      editionOverride?.title ??
      doc.editions?.docs?.[0]?.title ??
      doc.title ??
      "Sans titre",
    authors: doc.author_name ?? [],
    year: doc.first_publish_year ?? null,
    // The picked edition's own cover, when it has one — a work's `cover_i`
    // is a single default that doesn't follow which edition is shown.
    coverUrl:
      coverUrl(firstPositiveCover(editionOverride?.covers)) ??
      coverUrl(doc.cover_i),
    // Every subject, not the first ten displaySubjects keeps.
    isAdult: isAdultBySubjects(doc.subject),
  };
}

/** A work's page, from its record, its search doc and the edition shown. */
export function toBookDetails({
  id,
  work,
  doc,
  pickedOlid,
  manuallyPicked,
  editionDetail,
  lang,
  sameAuthorBooks,
}: {
  id: string;
  work: OpenLibraryWork;
  doc: OpenLibraryDoc | undefined;
  /** The edition shown, picked by hand or by Solr for `lang`. */
  pickedOlid: string | null;
  manuallyPicked: boolean;
  editionDetail: OpenLibraryEditionDetail | undefined;
  lang: string;
  sameAuthorBooks: BookSummaryResponseDto[];
}): ProviderBookDetails {
  const nestedEdition = doc?.editions?.docs?.[0];
  // `editionDetail` is the same picked edition in both the auto-pick and
  // manual-pick paths (it's fetched from `pickedOlid`, not gated on
  // `manuallyPicked`) — so its own title/cover apply either way, not just for
  // an explicit pick.
  const summary = doc
    ? toSummary(doc, editionDetail)
    : {
        source: BookSource.OPEN_LIBRARY,
        sourceId: id,
        title: editionDetail?.title ?? work.title ?? "Sans titre",
        authors: [],
        year: parseYear(work.first_publish_date),
        coverUrl:
          coverUrl(firstPositiveCover(editionDetail?.covers)) ??
          coverUrl(work.covers?.[0]),
        isAdult: isAdultBySubjects(work.subjects),
      };

  // Links to the specific, concrete edition rather than the abstract work
  // page — "work" isn't a real book on Open Library, may not be in the
  // requested language, and reads oddly as a rating's destination.
  const bookUrl = pickedOlid
    ? `${OPEN_LIBRARY_API_URL}/books/${pickedOlid}`
    : `${OPEN_LIBRARY_API_URL}/works/${id}`;

  return {
    summary,
    authorRefs: doc ? authorRefs(doc) : [],
    // The edition's own synopsis when it has one (e.g. a translation's
    // back-cover text) — the work's description is usually in whatever
    // language the original cataloger wrote in, not necessarily `lang`.
    overview: description(editionDetail?.description ?? work.description),
    subtitle: work.subtitle ?? doc?.subtitle ?? null,
    // This edition's own publisher/page count, falling back to the Solr
    // work-doc aggregate when the edition record doesn't have one.
    publisher: editionDetail?.publishers?.[0] ?? doc?.publisher?.[0] ?? null,
    genres: displaySubjects(doc?.subject ?? work.subjects ?? []),
    pageCount:
      editionDetail?.number_of_pages ??
      parsePagination(editionDetail?.pagination) ??
      doc?.number_of_pages_median ??
      null,
    editionKey: pickedOlid ?? null,
    releaseDate: toIsoDate(work.first_publish_date),
    website: bookUrl,
    sameAuthorBooks,
    ratings: toRatings(doc, bookUrl),
    externalIds: [{ source: BookSource.OPEN_LIBRARY, externalId: id }],
    editionCount: doc?.edition_count ?? null,
    // The direct `/books/{OLID}.json` fetch (isbn_13/isbn_10) over the
    // Solr-nested doc's `isbn`, which is only populated on the auto-pick
    // path — both point at the same edition either way.
    isbn:
      editionDetail?.isbn_13?.[0] ??
      editionDetail?.isbn_10?.[0] ??
      nestedEdition?.isbn?.[0] ??
      null,
    series: editionDetail?.series?.[0] ?? null,
    seriesKey: doc ? mainSeries(doc) : null,
    language: languageLabel(
      editionLanguageCode(editionDetail) ?? nestedEdition?.language?.[0],
      lang,
    ),
    firstSentence: firstSentenceText(editionDetail?.first_sentence),
    // Solr's `ebook_access` (public vs. borrowable) only comes back on the
    // nested doc from the lang-based auto-pick; a manually picked edition
    // falls back to "has an Internet Archive scan at all", a coarser but
    // reasonable proxy since that field isn't in the raw edition record.
    readOnlineUrl: manuallyPicked
      ? editionDetail?.ocaid
        ? `https://archive.org/details/${editionDetail.ocaid}`
        : null
      : readOnlineUrl(nestedEdition, editionDetail),
    externalLinks: editionExternalLinks(editionDetail),
  };
}

/**
 * The distinct editions (by language) available for the manual selector —
 * one entry per language found among the work's catalogued editions,
 * keeping the best-scoring one per language (see `editionScore`) rather
 * than just the first encountered, since `/works/{id}/editions.json`
 * returns editions newest-catalogued first, not ranked by quality — the
 * first one for a language is as likely to be a bare-bones reprint with no
 * cover or synopsis as a well-filled-in record. Editions with no
 * `languages` field at all are skipped — this selector picks a *language*,
 * and an edition that can't be labeled with one is indistinguishable from
 * an already-listed one to a user, not a real alternative.
 */
export function editionPerLanguage(
  entries: OpenLibraryEditionDetail[],
  lang: string,
): BookEditionResponseDto[] {
  const byLanguage = new Map<
    string,
    { olid: string; edition: OpenLibraryEditionDetail; score: number }
  >();

  for (const edition of entries) {
    const olid = idFromKey(edition.key);
    const code = editionLanguageCode(edition);
    if (!olid || !code) continue;

    const score = editionScore(edition);
    const existing = byLanguage.get(code);
    if (existing && existing.score >= score) continue;

    byLanguage.set(code, { olid, edition, score });
  }

  return [...byLanguage.entries()].map(([code, { olid, edition }]) => ({
    key: olid,
    title: edition.title ?? "Sans titre",
    language: languageLabel(code, lang),
    coverUrl: coverUrl(firstPositiveCover(edition.covers)),
  }));
}

/**
 * A series' numbered volumes, in order. Novellas ("2.5") and omnibuses
 * ("1-3") are left out, and of two works sharing a number the one with more
 * editions stays. Null when fewer than two volumes remain.
 */
export function toSeries(
  seriesKey: string,
  docs: OpenLibraryDoc[],
): ProviderBookSeries | null {
  let title: string | null = null;
  const byPosition = new Map<
    number,
    { doc: OpenLibraryDoc; editions: number }
  >();

  for (const doc of docs) {
    const index = doc.series_key?.indexOf(seriesKey) ?? -1;
    const position = doc.series_position?.[index];
    if (index < 0 || !position || !WHOLE_NUMBER.test(position)) continue;
    title ??= doc.series_name?.[index] ?? null;
    const editions = doc.edition_count ?? 0;
    const held = byPosition.get(Number(position));

    if (!held || editions > held.editions) {
      byPosition.set(Number(position), { doc, editions });
    }
  }

  if (byPosition.size < 2) return null;
  return {
    key: seriesKey,
    title: title ?? seriesKey,
    members: [...byPosition.entries()]
      .sort(([a], [b]) => a - b)
      .map(([position, { doc }]) => ({ ...toSummary(doc), position })),
  };
}

export function toAuthorMatch(
  doc: OpenLibraryAuthorDoc,
): OpenLibraryAuthorMatch {
  return {
    id: doc.key,
    name: doc.name,
    // `default=false`: a 404 instead of a blank placeholder, so the web
    // falls back to initials.
    photoUrl: `https://covers.openlibrary.org/a/olid/${doc.key}-M.jpg?default=false`,
    workCount: doc.work_count ?? 0,
    topWork: doc.top_work?.trim() || null,
  };
}

/**
 * Each author with their key. Solr returns `author_name` and `author_key`
 * index for index; a name without a key can't be linked and is left out.
 */
function authorRefs(doc: OpenLibraryDoc): CreatorRefResponseDto[] {
  return (doc.author_name ?? []).flatMap((name, i) => {
    const id = doc.author_key?.[i];
    return id ? [{ source: CreatorSource.OPEN_LIBRARY, id, name }] : [];
  });
}

/** The first series the work is a whole-numbered volume of, if any. */
function mainSeries(doc: OpenLibraryDoc): string | null {
  const index = (doc.series_position ?? []).findIndex((p) =>
    WHOLE_NUMBER.test(p),
  );
  return index < 0 ? null : (doc.series_key?.[index] ?? null);
}

/**
 * "/works/OL893414W" → "OL893414W", "/books/OL62190138M" → "OL62190138M".
 * Null when there is no id to extract.
 */
export function idFromKey(key: string | undefined): string | null {
  const id = key?.split("/").filter(Boolean).pop();
  return id ?? null;
}

function firstSentenceText(
  raw: OpenLibraryEditionDetail["first_sentence"],
): string | null {
  const text = typeof raw === "string" ? raw : raw?.value;
  return text?.trim() || null;
}

/**
 * Where else to find this edition, from its own cross-reference identifiers.
 * Amazon links to a search rather than a direct product page: the ASIN is
 * US-marketplace-specific, and a direct `/dp/` link could 404 or land on the
 * wrong storefront for a reader outside it.
 */
function editionExternalLinks(
  edition: OpenLibraryEditionDetail | undefined,
): { label: string; url: string }[] {
  const links: { label: string; url: string }[] = [];

  const goodreads = edition?.identifiers?.goodreads?.[0];

  if (goodreads) {
    links.push({
      label: "Goodreads",
      url: `https://www.goodreads.com/book/show/${goodreads}`,
    });
  }

  const librarything = edition?.identifiers?.librarything?.[0];

  if (librarything) {
    links.push({
      label: "LibraryThing",
      url: `https://www.librarything.com/work/${librarything}`,
    });
  }

  const amazonAsin = edition?.identifiers?.amazon?.[0];

  if (amazonAsin) {
    links.push({
      label: "Amazon",
      url: `https://www.amazon.com/s?k=${encodeURIComponent(amazonAsin)}`,
    });
  }

  return links;
}

// `Intl.DisplayNames` translates a language code into the requested UI
// locale on its own — no hand-maintained code→label table to keep in sync,
// and it understands Open Library's ISO 639-2 codes directly (both the
// bibliographic variant it actually returns, e.g. "fre"/"ger"/"chi", and the
// terminology one, e.g. "fra"/"deu"/"zho") in addition to 639-1. Cached per
// locale — constructing one isn't free and `languageLabel` runs in a loop
// over up to `EDITIONS_SCAN_LIMIT` editions.
const displayNamesByLocale = new Map<string, Intl.DisplayNames>();

function languageLabel(code: string | undefined, lang: string): string | null {
  if (!code) return null;

  let displayNames = displayNamesByLocale.get(lang);

  if (!displayNames) {
    displayNames = new Intl.DisplayNames([lang], { type: "language" });
    displayNamesByLocale.set(lang, displayNames);
  }

  // Throws on a code Intl can't parse as a language subtag at all (rare,
  // malformed OL data) — shown as-is rather than hidden, so the edition
  // still displays something.
  try {
    return capitalize(displayNames.of(code) ?? code);
  } catch {
    return code;
  }
}

// A UI label ("Anglais"), not running prose — Intl.DisplayNames follows each
// locale's own convention for language names in a sentence, which for French
// is lowercase ("anglais").
function capitalize(text: string): string {
  return text.length > 0 ? text[0].toUpperCase() + text.slice(1) : text;
}

/**
 * How "worth showing" an edition record is, for picking the best one per
 * language in `getEditions()`. Weighted toward `description` — verified
 * that among a language's editions, whichever one happens to be picked has
 * roughly double the chance of carrying its own (translated) synopsis when
 * scored this way instead of just taking the first one found.
 */
function editionScore(edition: OpenLibraryEditionDetail): number {
  let score = 0;
  if (edition.description) score += 3;
  if (firstPositiveCover(edition.covers) !== undefined) score += 2;
  if (edition.number_of_pages) score += 1;
  if (edition.isbn_13?.length) score += 1;
  return score;
}

/** "/languages/eng" (from `/books/{OLID}.json`'s `languages[].key`) → "eng". */
function editionLanguageCode(
  edition: OpenLibraryEditionDetail | undefined,
): string | undefined {
  return idFromKey(edition?.languages?.[0]?.key) ?? undefined;
}

/**
 * A link to read the picked edition online, when Open Library has a fully
 * public scan of it on the Internet Archive. Deliberately excludes
 * "borrowable" — that needs an Internet Archive account and a wait for a
 * lending copy, which isn't the one-click "read online" this link promises.
 */
function readOnlineUrl(
  nestedEdition: OpenLibraryNestedEdition | undefined,
  editionDetail: OpenLibraryEditionDetail | undefined,
): string | null {
  if (nestedEdition?.ebook_access !== "public" || !editionDetail?.ocaid) {
    return null;
  }

  return `https://archive.org/details/${editionDetail.ocaid}`;
}

/**
 * Subjects worth showing as genre chips. Open Library's subject list is
 * crowd-sourced and mixes real genres with machine tags
 * ("nyt:mass-market-monthly=2021-11-07"), sentence-long descriptions and
 * case variants of one another — all filtered out here.
 */
function displaySubjects(subjects: string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];

  for (const subject of subjects) {
    const trimmed = subject.trim();
    const key = trimmed.toLowerCase();

    if (
      trimmed.length === 0 ||
      trimmed.length > MAX_GENRE_LENGTH ||
      /[:=]/.test(trimmed) ||
      seen.has(key)
    ) {
      continue;
    }

    seen.add(key);
    kept.push(trimmed);
    if (kept.length === MAX_GENRES) break;
  }

  return kept;
}

/** Open Library's own average rating (1–5), when the work has one. */
function toRatings(
  doc: OpenLibraryDoc | undefined,
  url: string,
): RatingResponseDto[] {
  if (!doc?.ratings_average) return [];

  const count = doc.ratings_count ? ` (${doc.ratings_count})` : "";
  const average = Math.round(doc.ratings_average * 10) / 10;
  return [{ source: "Open Library", score: `${average}/5${count}`, url }];
}

/**
 * Free-form fallback for page count when `number_of_pages` is absent —
 * "245 p.", "396 pages", "288" have all been observed. Null for anything
 * that doesn't start with a number rather than guessing.
 */
function parsePagination(pagination: string | undefined): number | null {
  const match = /^\d+/.exec(pagination ?? "");
  return match ? Number(match[0]) : null;
}

function parseYear(publishDate: string | undefined): number | null {
  const year = Number(/\d{4}/.exec(publishDate ?? "")?.[0]);
  return Number.isInteger(year) ? year : null;
}

/**
 * Keep only full YYYY-MM-DD dates as an ISO string; the free-form dates Open
 * Library carries for older works ("1965", "October 1965") → null.
 */
function toIsoDate(publishDate: string | undefined): string | null {
  if (!publishDate || !/^\d{4}-\d{2}-\d{2}$/.test(publishDate)) return null;
  const date = new Date(publishDate);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
