import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../../common/app.exception";
import { chunk } from "../../common/array.util";
import {
  type ProviderHttpClient,
  ProviderHttpService,
} from "../../quota/provider-http.service";
import type { PersonPageResponseDto } from "../../work/dto/person-page-response.dto";
import type { BookEditionResponseDto } from "../dto/book-edition-response.dto";
import type { BookSummaryResponseDto } from "../dto/book-summary-response.dto";
import type {
  ProviderBookDetails,
  ProviderBookSeries,
} from "./book-provider.types";
import {
  type OpenLibraryAuthor,
  toAuthorPage,
} from "./open-library-author.mapper";
import {
  editionPerLanguage,
  idFromKey,
  OPEN_LIBRARY_API_URL,
  type OpenLibraryAuthorDoc,
  type OpenLibraryAuthorMatch,
  type OpenLibraryDoc,
  type OpenLibraryEditionDetail,
  type OpenLibraryWork,
  toAuthorMatch,
  toBookDetails,
  toSeries,
  toSummary,
} from "./open-library.mapper";

// Open Library allows 3 requests per second to a caller whose User-Agent
// gives a contact, 1 otherwise (https://openlibrary.org/developers/api).
const IDENTIFIED_REQUEST_INTERVAL_MS = 334;
const ANONYMOUS_REQUEST_INTERVAL_MS = 1000;

// Open Library has no "similar books" endpoint; other works by the primary
// author is the closest equivalent. Capped so the carousel stays a quick
// browse, not an endless scroll.
const MAX_SAME_AUTHOR_BOOKS = 10;

const SEARCH_LIMIT = 20;

// Batch size for `searchByIsbns()` — one "isbn:(A OR B OR …)" query per chunk.
// Deliberately small: every matched doc carries its *complete* edition ISBN
// list (700+ entries for a popular work), which is what the mapping back to
// the requested ISBNs needs, so a large batch means a multi-megabyte response.
const ISBN_BATCH_SIZE = 20;

// Solr fields to fetch. Requested explicitly — the default response carries
// dozens of fields (including full-text snippets) we never read.
const SEARCH_FIELDS = [
  "key",
  "title",
  "subtitle",
  "author_name",
  "author_key",
  "first_publish_year",
  "cover_i",
  "number_of_pages_median",
  "publisher",
  "subject",
  "ratings_average",
  "ratings_count",
  "edition_count",
].join(",");

// Same, plus the edition ISBNs the bulk lookup maps its results back through.
// Left out of SEARCH_FIELDS: a work's `isbn` list can run to 700+ entries.
const ISBN_SEARCH_FIELDS = `${SEARCH_FIELDS},isbn`;

// The work doc's plain `language`/`isbn` fields are aggregated across every
// edition ever catalogued, with no way to tell which entry belongs to which
// edition — `language[0]` can just as easily be an unrelated translation.
// Nesting `editions` in the same /search.json call with `lang=` makes Open
// Library pick one concrete edition itself, no extra request
// (https://openlibrary.org/dev/docs/api/search). The language match is not a
// hard filter upstream, hence getDetails() reading `editions.docs[0].language`
// back rather than assuming it equals `lang`.
const DETAILS_FIELDS = `${SEARCH_FIELDS},series_key,series_position,editions,editions.key,editions.title,editions.language,editions.isbn,editions.ebook_access`;

// Same trick for search results: the nested edition's own title (in the
// requested language) reads far better than the work's single canonical
// title, which is often the original-language one (e.g. a French reader
// searching would otherwise see "Harry Potter and the Philosopher's Stone").
const SEARCH_FIELDS_WITH_EDITIONS = `${SEARCH_FIELDS},editions,editions.title`;

// An author's works, enough to sort, group by series and title each in the
// viewer's language when an edition in it exists.
const AUTHOR_WORKS_FIELDS =
  "key,title,author_key,first_publish_year,edition_count,cover_i,series_key,series_name,series_position,editions,editions.title,editions.language";
// Stephen King has ~640 works on Open Library; nobody has more than a few
// thousand, and the page drops most of them anyway.
const AUTHOR_WORKS_LIMIT = 1000;
// Picking each work's edition in the viewer's language takes Solr 3 to 10 s
// for a prolific author. Cutting it at the usual 10 s restarted the query from
// scratch, until the browser gave up. Stays under the web's 30 s.
const AUTHOR_WORKS_TIMEOUT_MS = 25_000;

// A series' volumes, each titled in the requested language like a search.
const SERIES_FIELDS = `${SEARCH_FIELDS_WITH_EDITIONS},series_key,series_name,series_position`;

// Far beyond any real series (Discworld has 41 volumes), short of an omnibus
// flood.
const SERIES_LIMIT = 100;

// Fallback when no caller-supplied language is available (e.g. bulk import).
// `search()`/`getDetails()` accept a `lang` argument for the signed-in user's
// own locale — see `BooksController` for where that's read from.
const DEFAULT_LANG = "en";

// `/works/{id}/editions.json` returns editions newest-catalogued first, not
// grouped or ranked by language — verified against Harry Potter (400
// editions, 49 languages): a limit of 50 only ever surfaces ~15 languages
// (and can miss major ones like French entirely, since which languages got
// a *recent* addition is arbitrary), while 500 in a single request reliably
// surfaces all of them, still bounded to <500 KB even for a 6000-edition
// work (the Bible). Not worth paginating further — one request either way.
const EDITIONS_SCAN_LIMIT = 500;

/** A page of `/search.json`. */
interface OpenLibrarySearchResponse {
  docs?: OpenLibraryDoc[];
}

/** The body of `/works/{id}/editions.json` — a page of raw edition records. */
interface OpenLibraryEditionsResponse {
  entries?: OpenLibraryEditionDetail[];
}

const AUTHOR_MATCH_LIMIT = 10;

// Merged works can chain (A → B → C). Bounded so a cycle can't spin forever.
const MAX_REDIRECT_HOPS = 3;

/** An Open Library series id. */
const SERIES_KEY = /^OL\d+L$/;
const AUTHOR_KEY = /^OL\d+A$/;

/**
 * Books, from Open Library — the sole book source. Keyless and unmetered,
 * unlike the Google Books API it replaced. Two shapes are used together:
 * `/search.json` (Solr) for search *and* for a work's aggregate metadata
 * (page count, publishers, subjects, rating), and `/works/{id}.json` for the
 * description Solr does not carry.
 */
@Injectable()
export class OpenLibraryProvider {
  constructor(http: ProviderHttpService) {
    this.client = http.client({
      provider: "openLibrary",
      sourceLabel: "Open Library",
      identify: true,
      minIntervalMs: http.contact
        ? IDENTIFIED_REQUEST_INTERVAL_MS
        : ANONYMOUS_REQUEST_INTERVAL_MS,
    });
  }

  private readonly client: ProviderHttpClient;

  /** `lang` (ISO 639-1, e.g. "fr"): the signed-in user's locale, when known. */
  async search(
    query: string,
    lang?: string,
  ): Promise<BookSummaryResponseDto[]> {
    const data = await this.searchDocs(query, SEARCH_LIMIT, {
      fields: lang ? SEARCH_FIELDS_WITH_EDITIONS : undefined,
      lang,
    });
    return data.map((doc) => toSummary(doc));
  }

  /**
   * The books Open Library readers most often marked as read: the classics a
   * newcomer has most likely read, for the starter deck (UX-09).
   */
  async mostReadPage(
    page: number,
    limit: number,
    lang?: string,
  ): Promise<BookSummaryResponseDto[]> {
    const data = await this.searchDocs("*:*", limit, {
      sort: "already_read",
      fields: lang ? SEARCH_FIELDS_WITH_EDITIONS : undefined,
      lang,
      page,
    });
    return data.map((doc) => toSummary(doc));
  }

  async searchByIsbn(isbn: string): Promise<BookSummaryResponseDto | null> {
    const [doc] = await this.searchDocs(`isbn:${isbn}`, 1);
    return doc ? toSummary(doc) : null;
  }

  /**
   * Resolve many ISBNs in as few requests as possible: chunks of up to
   * {@link ISBN_BATCH_SIZE} joined into one "isbn:(A OR B OR …)" query each,
   * instead of one call per ISBN — a bulk import can carry hundreds of ISBNs.
   * A doc is mapped back to the requested ISBNs through its own edition list.
   * No per-ISBN retry: an ISBN whose chunk request fails is reported in
   * `failedIsbns`, not retried individually.
   */
  async searchByIsbns(isbns: string[]): Promise<{
    matches: Map<string, BookSummaryResponseDto>;
    failedIsbns: string[];
  }> {
    const matches = new Map<string, BookSummaryResponseDto>();
    const failedIsbns: string[] = [];

    for (const batch of chunk(isbns, ISBN_BATCH_SIZE)) {
      try {
        const params = new URLSearchParams({
          q: `isbn:(${batch.join(" OR ")})`,
          limit: String(batch.length),
          fields: ISBN_SEARCH_FIELDS,
        });
        const data = await this.get<OpenLibrarySearchResponse>(
          `/search.json?${params}`,
        );

        for (const doc of data.docs ?? []) {
          const summary = toSummary(doc);

          for (const isbn of doc.isbn ?? []) {
            if (batch.includes(isbn) && !matches.has(isbn)) {
              matches.set(isbn, summary);
            }
          }
        }
      } catch {
        failedIsbns.push(...batch);
      }
    }

    return { matches, failedIsbns };
  }

  /**
   * `lang` (ISO 639-1, e.g. "fr"): the signed-in user's locale, when known.
   * `editionKey`: an OLID from `getEditions()` — when given, that exact
   * edition is shown instead of the one `lang` would auto-pick.
   */
  getDetails(
    sourceId: string,
    lang: string = DEFAULT_LANG,
    editionKey?: string,
  ): Promise<ProviderBookDetails> {
    return this.fetchDetails(sourceId, lang, editionKey, true);
  }

  /**
   * `getDetails()` for persisting: what's only shown live (same-author
   * books) is left out, sparing a call per book on imports and refreshes.
   */
  getStoredDetails(sourceId: string): Promise<ProviderBookDetails> {
    return this.fetchDetails(sourceId, DEFAULT_LANG, undefined, false);
  }

  private async fetchDetails(
    sourceId: string,
    lang: string,
    editionKey: string | undefined,
    withSameAuthorBooks: boolean,
  ): Promise<ProviderBookDetails> {
    // A merged work resolves to another id; everything below keys off the
    // canonical one so the cache never stores the stale alias.
    const { id, work } = await this.fetchWork(sourceId);
    // The work document itself carries no page count, publisher or rating —
    // Solr aggregates those across the work's editions, so both are needed.
    // `lang`/`editions.*` (DETAILS_FIELDS) nest one language-matched edition
    // right in this same response — see the note on DETAILS_FIELDS.
    const [doc] = await this.searchDocs(`key:/works/${id}`, 1, {
      fields: DETAILS_FIELDS,
      lang,
    }).catch(() => []);
    const nestedEdition = doc?.editions?.docs?.[0];
    // A manually picked edition overrides Solr's lang-based one; everything
    // edition-specific below then comes straight from the targeted
    // `/books/{OLID}.json` fetch instead of the nested Solr doc, which only
    // ever carries the one edition `lang` matched.
    const pickedOlid = editionKey ?? idFromKey(nestedEdition?.key);
    // One more targeted fetch for the fields the nested doc doesn't carry
    // (description override, series, first sentence, cross-reference ids) —
    // a single `/books/{OLID}.json` call, not a full editions listing.
    const editionDetail = await this.fetchEditionDetail(pickedOlid).catch(
      () => undefined,
    );

    return toBookDetails({
      id,
      work,
      doc,
      pickedOlid,
      manuallyPicked: !!editionKey,
      editionDetail,
      lang,
      sameAuthorBooks: withSameAuthorBooks
        ? await this.sameAuthorBooks(id, doc?.author_key?.[0])
        : [],
    });
  }

  /** One edition per language, for the manual selector: see `editionPerLanguage`. */
  async getEditions(
    sourceId: string,
    lang: string = DEFAULT_LANG,
  ): Promise<BookEditionResponseDto[]> {
    // Tried directly first — most works are never merged, so this is 1 call
    // instead of 2. `editions.json` doesn't follow a merged work's redirect
    // itself (verified: 404s on a stale id), so `fetchWork` is only paid for
    // — and its own error left to propagate for a genuinely unknown id —
    // when the direct attempt actually failed.
    let data = await this.fetchEditionsPage(sourceId).catch(() => undefined);

    if (!data) {
      const { id } = await this.fetchWork(sourceId);
      data = await this.fetchEditionsPage(id).catch(() => undefined);
    }

    return editionPerLanguage(data?.entries ?? [], lang);
  }

  private fetchEditionsPage(
    workId: string,
  ): Promise<OpenLibraryEditionsResponse> {
    return this.get<OpenLibraryEditionsResponse>(
      `/works/${encodeURIComponent(workId)}/editions.json?limit=${EDITIONS_SCAN_LIMIT}`,
    );
  }

  /** The work an edition belongs to — book pages are keyed by work, not edition. */
  async workIdForEdition(olid: string): Promise<string | null> {
    const edition = await this.fetchEditionDetail(olid);
    return idFromKey(edition?.works?.[0]?.key);
  }

  /** The full record for one edition — series, first sentence, cross-reference ids. */
  private async fetchEditionDetail(
    olid: string | null,
  ): Promise<OpenLibraryEditionDetail | undefined> {
    if (!olid) return undefined;
    return this.get<OpenLibraryEditionDetail>(
      `/books/${encodeURIComponent(olid)}.json`,
    );
  }

  /**
   * Fetch a work, following the redirect stub Open Library serves for works
   * that were merged into another one (a stale id kept as a permalink), and
   * report the id it ultimately resolved to.
   */
  private async fetchWork(
    sourceId: string,
  ): Promise<{ id: string; work: OpenLibraryWork }> {
    let id = sourceId;

    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
      const work = await this.get<OpenLibraryWork>(
        `/works/${encodeURIComponent(id)}.json`,
        "Book not found on Open Library",
      );

      const target =
        work.type?.key === "/type/redirect" ? idFromKey(work.location) : null;
      if (!target) return { id, work };

      id = target;
    }

    throw new AppException(
      HttpStatus.NOT_FOUND,
      ErrorCode.CatalogItemNotFound,
      undefined,
      "Book not found on Open Library",
    );
  }

  /** Other works by the primary author, excluding this one. */
  private async sameAuthorBooks(
    excludeId: string,
    authorKey: string | undefined,
  ): Promise<BookSummaryResponseDto[]> {
    if (!authorKey) return [];

    // Ranked by rating rather than relevance: with no query term to score
    // against, Solr's default order for an author is essentially arbitrary.
    const docs = await this.searchDocs(
      `author_key:${authorKey}`,
      MAX_SAME_AUTHOR_BOOKS + 1,
      { sort: "rating" },
    ).catch(() => []);

    return docs
      .map((doc) => toSummary(doc))
      .filter((b) => b.sourceId !== excludeId)
      .slice(0, MAX_SAME_AUTHOR_BOOKS);
  }

  /**
   * A series' numbered volumes, in order, titled in `lang` when an edition
   * in it exists. Novellas ("2.5") and omnibuses ("1-3") are left out, and
   * of two works sharing a number the one with more editions stays. Null
   * when fewer than two volumes remain.
   */
  async getSeries(
    seriesKey: string,
    lang: string = DEFAULT_LANG,
  ): Promise<ProviderBookSeries | null> {
    // Interpolated into a Solr query: an Open Library series id, nothing else.
    if (!SERIES_KEY.test(seriesKey)) return null;
    const docs = await this.searchDocs(
      `series_key:${seriesKey}`,
      SERIES_LIMIT,
      {
        fields: SERIES_FIELDS,
        lang,
      },
    );
    return toSeries(seriesKey, docs);
  }

  /**
   * Authors whose name matches, in Open Library's order. Each author record
   * stands apart: one writer can have several (Stephen King has two, of 669
   * and 72 works).
   */
  async searchAuthors(query: string): Promise<OpenLibraryAuthorMatch[]> {
    const params = new URLSearchParams({
      q: query,
      limit: String(AUTHOR_MATCH_LIMIT),
      fields: "key,name,work_count,top_work",
    });
    const data = await this.get<{ docs?: OpenLibraryAuthorDoc[] }>(
      `/search/authors.json?${params.toString()}`,
    );
    return (data.docs ?? [])
      .filter((doc) => AUTHOR_KEY.test(doc.key))
      .map(toAuthorMatch);
  }

  /**
   * Who an author is, without their books: one quick call, for the page to
   * show while {@link getAuthorPage} is still reading them.
   */
  async getAuthorProfile(id: string): Promise<PersonPageResponseDto> {
    assertAuthorKey(id);
    const author = await this.authorRecord(id);
    return toAuthorPage(id, author, [], DEFAULT_LANG, 0);
  }

  /**
   * An author's page: who they are, their books (series and all), and how
   * many rare publications were left out. See `toAuthorPage` for the rules.
   */
  async getAuthorPage(
    id: string,
    lang: string = DEFAULT_LANG,
  ): Promise<PersonPageResponseDto> {
    assertAuthorKey(id);
    const [author, docs] = await Promise.all([
      this.authorRecord(id),
      this.searchDocs(`author_key:${id}`, AUTHOR_WORKS_LIMIT, {
        fields: AUTHOR_WORKS_FIELDS,
        lang,
        timeoutMs: AUTHOR_WORKS_TIMEOUT_MS,
      }),
    ]);

    return toAuthorPage(id, author, docs, lang, new Date().getUTCFullYear());
  }

  private authorRecord(id: string): Promise<OpenLibraryAuthor> {
    return this.get<OpenLibraryAuthor>(
      `/authors/${id}.json`,
      "Author not found on Open Library",
    );
  }

  private async searchDocs(
    query: string,
    limit: number,
    options: {
      sort?: string;
      fields?: string;
      lang?: string;
      page?: number;
      timeoutMs?: number;
    } = {},
  ): Promise<OpenLibraryDoc[]> {
    const params = new URLSearchParams({
      q: query,
      limit: String(limit),
      fields: options.fields ?? SEARCH_FIELDS,
    });
    if (options.sort) params.set("sort", options.sort);
    if (options.lang) params.set("lang", options.lang);
    if (options.page) params.set("page", String(options.page));

    const data = await this.get<OpenLibrarySearchResponse>(
      `/search.json?${params}`,
      undefined,
      options.timeoutMs,
    );
    return data.docs ?? [];
  }

  /**
   * GET an Open Library path. No API key: the usage policy asks for a
   * `User-Agent` identifying the caller instead. Retries transient failures
   * (429 rate limit, 5xx) with backoff — a bulk import can fire hundreds of
   * calls in a burst; honours `Retry-After` when Open Library sends one.
   */
  private async get<T>(
    path: string,
    notFoundMessage?: string,
    timeoutMs?: number,
  ): Promise<T> {
    return this.client.fetchJson<T>(
      `${OPEN_LIBRARY_API_URL}${path}`,
      { headers: { Accept: "application/json" } },
      { notFoundMessage, timeoutMs },
    );
  }
}

// An author id comes from the page's URL, then goes into a path and a Solr query.
function assertAuthorKey(id: string): void {
  if (AUTHOR_KEY.test(id)) return;
  throw new AppException(
    HttpStatus.NOT_FOUND,
    ErrorCode.CatalogPersonNotFound,
    undefined,
    `Not an Open Library author id: ${id}`,
  );
}
