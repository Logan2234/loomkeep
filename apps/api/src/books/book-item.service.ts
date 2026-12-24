import type { BookSource } from "@loomkeep/shared/enums";
import { Domain } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { BookItem } from "@prisma/client";
import {
  assertSomeRefreshed,
  isCatalogFresh,
  notFailedSince,
  type RefreshOutcome,
  summarizeRefresh,
} from "../common/catalog-sync.util";
import { mapWithConcurrency } from "../common/concurrency.util";
import { DAY_MS } from "../common/date.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { isDomainOffered } from "../instance-settings/instance-domains";
import { JOB_KEYS } from "../jobs/job-keys";
import {
  JOB_SKIPPED,
  JobRunService,
  type JobSkipped,
} from "../jobs/job-run.service";
import { PrismaService } from "../prisma/prisma.service";
import type { BookDetails } from "./dto/book-detail-response.dto";
import type { BookEditionResponseDto } from "./dto/book-edition-response.dto";
import type { BookSummaryResponseDto } from "./dto/book-summary-response.dto";
import type {
  BookCatalogProvider,
  ProviderBookDetails,
} from "./providers/book-provider.types";
import { OpenLibraryProvider } from "./providers/open-library.provider";

// A cached book referenced by users is refreshed at most once a day.

// The background refresh is far lazier than the on-demand TTL: a book's
// metadata barely moves, and each refresh costs Open Library (a volunteer-run
// API) three calls. It exists so stored books pick up new data at all — the
// ISBN the Goodreads export needs, for books stored before it was kept.
const BACKGROUND_SYNC_TTL_MS = 7 * DAY_MS;
const MAX_REFRESHED_PER_RUN = 100;
const REFRESH_CONCURRENCY = 2;

@Injectable()
export class BookItemService {
  private readonly logger = new Logger(BookItemService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly openLibraryProvider: OpenLibraryProvider,
    private readonly jobRuns: JobRunService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Every 6h, like the media and games refreshes: re-sync tracked books whose
   * cache is older than a week. Dropped books included — the Goodreads export
   * still lists them, on a "did-not-finish" shelf.
   */
  @Cron(CronExpression.EVERY_6_HOURS, { name: JOB_KEYS.BOOKS_REFRESH_STALE })
  async refreshStale(): Promise<number | JobSkipped> {
    // A domain the instance no longer offers may have lost its catalogue key.
    if (!isDomainOffered(this.config, Domain.BOOKS)) return 0;
    const run = await this.jobRuns.record(
      JOB_KEYS.BOOKS_REFRESH_STALE,
      async () => assertSomeRefreshed(await this.runRefreshStale(), "book"),
      summarizeRefresh("book item"),
    );
    return run === JOB_SKIPPED ? run : run.refreshed;
  }

  private async runRefreshStale(): Promise<RefreshOutcome> {
    const staleBefore = new Date(Date.now() - BACKGROUND_SYNC_TTL_MS);
    const items = await this.prisma.bookItem.findMany({
      where: {
        lastSyncedAt: { lt: staleBefore },
        entries: { some: {} },
        ...notFailedSince(staleBefore),
      },
      orderBy: { lastSyncedAt: "asc" },
      take: MAX_REFRESHED_PER_RUN,
      select: { id: true },
    });

    const outcomes = await mapWithConcurrency(
      items,
      REFRESH_CONCURRENCY,
      async (item): Promise<boolean> => {
        try {
          await this.forceRefresh(item.id);
          return true;
        } catch (err) {
          this.logger.error(`Refresh failed for book ${item.id}`, err);
          return false;
        }
      },
    );

    const failedIds = items.flatMap((item, i) => (outcomes[i] ? [] : item.id));
    await this.prisma.bookItem.updateMany({
      where: { id: { in: failedIds } },
      data: { syncFailedAt: new Date() },
    });
    return {
      refreshed: items.length - failedIds.length,
      failed: failedIds.length,
    };
  }

  /** Open Library is the only source today. */
  providerFor(): BookCatalogProvider {
    return this.openLibraryProvider;
  }

  /** Free-text catalogue search. `lang`: the signed-in user's locale, when known. */
  async search(
    query: string,
    lang?: string,
  ): Promise<BookSummaryResponseDto[]> {
    // An outage reads as "no results" to the user; the log is how an operator
    // tells the two apart.
    return this.openLibraryProvider.search(query, lang).catch((err) => {
      this.logger.warn("Open Library search failed", err);
      return [];
    });
  }

  /**
   * Resolve one book (an ISBN and/or a free-text query) to a single catalogue
   * work: ISBN first, then by query. Unlike `search()`, this does NOT swallow
   * provider errors — a bulk import needs to tell "the API call failed" apart
   * from "genuinely no match", so callers catch and handle it themselves.
   */
  async resolve(
    isbn: string | null,
    query: string,
  ): Promise<BookSummaryResponseDto | null> {
    if (isbn) {
      const byIsbn = await this.openLibraryProvider.searchByIsbn(isbn);
      if (byIsbn) return byIsbn;
    }

    const results = await this.openLibraryProvider.search(query);
    return results[0] ?? null;
  }

  /**
   * Bulk-resolve many ISBNs in as few calls as possible — see
   * `OpenLibraryProvider.searchByIsbns()`. No fallback: an ISBN reported in
   * `failedIsbns` is not retried individually.
   */
  resolveByIsbns(isbns: string[]): Promise<{
    matches: Map<string, BookSummaryResponseDto>;
    failedIsbns: string[];
  }> {
    return this.openLibraryProvider.searchByIsbns(isbns);
  }

  /**
   * Live details straight from the provider — nothing is persisted.
   * `lang`: the signed-in user's locale, when known. `editionKey`: an id
   * from `getEditions()`, to show that edition instead of `lang`'s auto-pick.
   */
  async getLiveDetails(
    source: BookSource,
    sourceId: string,
    lang?: string,
    editionKey?: string,
  ): Promise<BookDetails> {
    const details = await this.providerFor().getDetails(
      sourceId,
      lang,
      editionKey,
    );
    return {
      ...details.summary,
      authorRefs: details.authorRefs,
      overview: details.overview,
      subtitle: details.subtitle,
      publisher: details.publisher,
      genres: details.genres,
      pageCount: details.pageCount,
      editionKey: details.editionKey,
      releaseDate: details.releaseDate,
      website: details.website,
      sameAuthorBooks: details.sameAuthorBooks,
      ratings: details.ratings,
      editionCount: details.editionCount,
      isbn: details.isbn,
      series: details.series,
      seriesKey: details.seriesKey,
      language: details.language,
      firstSentence: details.firstSentence,
      readOnlineUrl: details.readOnlineUrl,
      externalLinks: details.externalLinks,
    };
  }

  /**
   * The distinct editions (by language) available for the manual selector.
   * `lang`: the signed-in user's locale, when known — each edition's
   * `language` is translated into it.
   */
  async getEditions(
    source: BookSource,
    sourceId: string,
    lang?: string,
  ): Promise<BookEditionResponseDto[]> {
    return this.providerFor().getEditions(sourceId, lang);
  }

  /**
   * On-demand cache entry point: called when a user starts referencing a book.
   * Fetches from the canonical source and persists the book with its external
   * IDs. Throttled by lastSyncedAt (24h TTL).
   */
  async upsertFromSource(
    source: BookSource,
    sourceId: string,
  ): Promise<BookItem> {
    const existingRef = await this.prisma.bookExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: { bookItem: true },
    });

    if (existingRef && isCatalogFresh(existingRef.bookItem.lastSyncedAt)) {
      return existingRef.bookItem;
    }

    let details: ProviderBookDetails;

    try {
      details = await this.providerFor().getStoredDetails(sourceId);
    } catch (err) {
      // A provider outage or rate limit mustn't block tracking a work the
      // cache already holds: the stale copy serves until the next refresh.
      if (!existingRef) throw err;
      this.logger.warn(
        `Open Library ${sourceId} unavailable, serving the cached copy`,
        err,
      );
      return existingRef.bookItem;
    }

    return this.persistDetails(source, details);
  }

  /**
   * Persist a book from details already fetched from the provider (create or
   * refresh).
   */
  async persistDetails(
    source: BookSource,
    details: ProviderBookDetails,
  ): Promise<BookItem> {
    const canonicalId = details.externalIds.find(
      (ext) => ext.source === source,
    )?.externalId;

    if (!canonicalId) {
      throw new Error(`Provider details for ${source} carry no ${source} id`);
    }

    const existingRef = await this.prisma.bookExternalId.findUnique({
      where: { source_externalId: { source, externalId: canonicalId } },
    });
    if (existingRef) return this.refresh(existingRef.bookItemId, details);

    try {
      return await this.createFresh(source, details);
    } catch (err) {
      // Two requests can reach here for the same uncached work (two users
      // tracking it at once, a double click, an import resolving in
      // parallel): the loser violates the external id's unique constraint.
      // The winner's row is what it was about to create — adopt it, as
      // MediaItemService does, rather than fail the request with a 500.
      if (!isUniqueViolation(err)) throw err;

      const winner = await this.prisma.bookExternalId.findUnique({
        where: { source_externalId: { source, externalId: canonicalId } },
        include: { bookItem: true },
      });
      if (winner) return winner.bookItem;
      throw err;
    }
  }

  /** Admin-triggered re-sync: refetches from the canonical source, bypassing the TTL. */
  async forceRefresh(bookItemId: string): Promise<BookItem> {
    const item = await this.prisma.bookItem.findUniqueOrThrow({
      where: { id: bookItemId },
      include: { externalIds: true },
    });
    const sourceId = item.externalIds.find(
      (ext) => ext.source === item.canonicalSource,
    )?.externalId;

    if (!sourceId) {
      throw new Error(`Book ${bookItemId} has no ${item.canonicalSource} id`);
    }

    const details = await this.providerFor().getStoredDetails(sourceId);
    return this.persistDetails(item.canonicalSource as BookSource, details);
  }

  private async createFresh(
    source: BookSource,
    details: ProviderBookDetails,
  ): Promise<BookItem> {
    return this.prisma.bookItem.create({
      data: {
        ...this.baseFields(details),
        canonicalSource: source,
        externalIds: {
          create: details.externalIds.map((ext) => ({
            source: ext.source,
            externalId: ext.externalId,
          })),
        },
      },
    });
  }

  private async refresh(
    bookItemId: string,
    details: ProviderBookDetails,
  ): Promise<BookItem> {
    const item = await this.prisma.bookItem.update({
      where: { id: bookItemId },
      data: this.baseFields(details),
    });

    for (const ext of details.externalIds) {
      await this.prisma.bookExternalId.upsert({
        where: {
          source_externalId: { source: ext.source, externalId: ext.externalId },
        },
        update: { bookItemId },
        create: { bookItemId, source: ext.source, externalId: ext.externalId },
      });
    }

    return item;
  }

  private baseFields(details: ProviderBookDetails) {
    return {
      title: details.summary.title,
      authors: details.summary.authors,
      coverUrl: details.summary.coverUrl,
      overview: details.overview,
      releaseDate: details.releaseDate ? new Date(details.releaseDate) : null,
      genres: details.genres,
      pageCount: details.pageCount,
      isbn: details.isbn,
      seriesKey: details.seriesKey,
      readOnlineUrl: details.readOnlineUrl,
      isAdult: details.summary.isAdult,
      lastSyncedAt: new Date(),
      syncFailedAt: null,
    };
  }
}
