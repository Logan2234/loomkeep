import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  BOOK_SORT_KEYS,
  type BookSortKey,
  type PagedResult,
  RealtimeEvent,
  SESSION_FILTER_PAUSED,
} from "@loomkeep/shared/contracts";
import {
  type BookSource,
  BookStatus,
  Domain,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import type { BookStatus as DbBookStatus, Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { toDateOrNull, utcDateKey } from "../common/date.util";
import { parseEnumList } from "../common/parse-enum-param.util";
import { compareReleases, compareTitles, timeMs } from "../common/sort.util";
import { EventsGateway } from "../events/events.gateway";
import {
  addToList,
  afterCursor,
  applyBulkUpdate,
  applyToEntries,
  assertBulkTarget,
  assertBulkUpdate,
  filterBatchQuery,
  splitBatch,
} from "../work/bulk-entries.util";
import type { ListEntriesFilters } from "../work/entry-lifecycle.util";
import {
  assertEntryOwnership,
  listEntryPage,
  nullableDateSort,
  pausedStatusClause,
  polymorphicTargetCleanup,
  RECENTLY_UPDATED_FIRST,
  searchTerm,
  titleContains,
  typedFinishOf,
} from "../work/entry-lifecycle.util";

import { retryAfterUniqueRace } from "../common/prisma-error.util";
import { ListService } from "../lists/list.service";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import { AgeGateService } from "../users/age-gate.service";
import { filterAdultContent } from "../users/age.util";
import type {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import type { PileSummaryResponseDto } from "../work/dto/pile-summary-response.dto";
import {
  LOAN_INCLUDE,
  loanUpdate,
  loanWhere,
  ownershipSourceUpdate,
} from "../work/entry-loan.util";
import { publishStatusChange } from "../work/entry-publish.util";
import { EntryAddedEvent, EntryRemovedEvent } from "../work/entry.events";
import {
  BOOK_PILE_STATUSES,
  bookPileItem,
  summarizePile,
} from "../work/pile.util";
import { SessionRemovedEvent } from "../work/session.events";
import { ENTRY_INCLUDE, toEntryDto } from "./book-entry.mapper";
import { BookItemService } from "./book-item.service";
import { BookMilestonesService } from "./book-milestones.service";
import { BookReadingService } from "./book-reading.service";
import type { BookDetailResponseDto } from "./dto/book-detail-response.dto";
import type { BookEntryResponseDto } from "./dto/book-entry-response.dto";
import type { BookItemResponseDto } from "./dto/book-item-response.dto";
import type { BulkUpdateBookEntriesBody } from "./dto/bulk-update-book-entries.dto";
import { UpdateBookEntryDto } from "./dto/update-book-entry.dto";
import { UpsertBookEntryDto } from "./dto/upsert-book-entry.dto";

// Entries always need the book + its external IDs (canonical sourceId), plus
// its reading history, most recent first.
/** The shared list filters, plus books anyone can read online for free. */
export interface BookListFilters extends ListEntriesFilters {
  freeToRead?: boolean;
}

const BOOK_STATUS_SORT_ORDER = [
  "TO_READ",
  "READING",
  "READ",
  "DROPPED",
] as const;

/** What ranking a book entry reads — a light slice of its DTO. */
type BookRow = Pick<
  BookEntryResponseDto,
  | "id"
  | "status"
  | "rating"
  | "currentPage"
  | "startedAt"
  | "finishedAt"
  | "createdAt"
> & {
  book: Pick<BookItemResponseDto, "title" | "authors" | "pageCount"> & {
    releaseDate: string | null;
  };
};

const BOOK_ROW_SELECT = {
  id: true,
  bookItemId: true,
  status: true,
  currentPage: true,
  startedAt: true,
  finishedAt: true,
  createdAt: true,
  bookItem: {
    select: { title: true, authors: true, pageCount: true, releaseDate: true },
  },
} satisfies Prisma.BookEntrySelect;

// The sorts on a stored column, which Postgres pages itself. Unset dates go
// last in the natural (newest first) order, where `timeMs` ranks them. Not
// "pages": an unknown page count ranks as 0, level with a real 0, which
// NULLS LAST would split.
const BOOK_SQL_SORTS: Partial<
  Record<
    BookSortKey,
    (asc: boolean) => Prisma.BookEntryOrderByWithRelationInput[]
  >
> = {
  added: (asc) => [{ createdAt: asc ? "asc" : "desc" }],
  finished: (asc) => [
    {
      finishedAt: nullableDateSort(asc),
    },
  ],
  started: (asc) => [
    {
      startedAt: nullableDateSort(asc),
    },
  ],
  released: (asc) => [
    {
      bookItem: {
        releaseDate: nullableDateSort(asc),
      },
    },
  ],
};

function readPct(e: BookRow): number {
  return e.book.pageCount ? e.currentPage / e.book.pageCount : 0;
}

// Base comparator per criterion (its natural order); `order: "asc"` negates it.
function compareBookEntries(
  sort: BookSortKey,
  a: BookRow,
  b: BookRow,
  locale: string | undefined,
): number {
  switch (sort) {
    case "title":
      return compareTitles(a.book.title, b.book.title, locale);
    case "author":
      return compareTitles(
        a.book.authors[0] ?? "",
        b.book.authors[0] ?? "",
        locale,
      );
    case "rating":
      return (b.rating ?? -1) - (a.rating ?? -1);
    case "pages":
      return (b.book.pageCount ?? 0) - (a.book.pageCount ?? 0);
    case "progress":
      return readPct(b) - readPct(a);
    case "finished":
      return timeMs(b.finishedAt) - timeMs(a.finishedAt);
    case "started":
      return timeMs(b.startedAt) - timeMs(a.startedAt);
    case "released":
      return compareReleases(a.book.releaseDate, b.book.releaseDate);
    case "status":
      return (
        BOOK_STATUS_SORT_ORDER.indexOf(a.status) -
        BOOK_STATUS_SORT_ORDER.indexOf(b.status)
      );
    case "added":
      return b.createdAt.localeCompare(a.createdAt);
  }
}

@Injectable()
export class BookLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookItemService: BookItemService,
    private readonly ageGate: AgeGateService,
    private readonly reviews: ReviewService,
    private readonly eventBus: EventEmitter2,
    private readonly events: EventsGateway,
    private readonly lists: ListService,
    private readonly milestones: BookMilestonesService,
    private readonly readings: BookReadingService,
  ) {}

  /** First touch of a book persists it (on-demand cache), then upserts the entry. */
  async upsertEntry(
    userId: string,
    dto: UpsertBookEntryDto,
  ): Promise<BookEntryResponseDto> {
    const bookItem = await this.bookItemService.upsertFromSource(
      dto.source,
      dto.sourceId,
    );

    // The detail page checks the catalogue's own flag, and so must
    // tracking the work straight from a search or an import.
    if (bookItem.isAdult) {
      const allowAdult = await this.ageGate.allowsAdultContent(userId);
      this.ageGate.assertAdultAllowed(true, allowAdult);
    }

    const before = await this.prisma.bookEntry.findUnique({
      where: { userId_bookItemId: { userId, bookItemId: bookItem.id } },
      select: { status: true, favorite: true },
    });

    const changes = {
      status: dto.status,
      notes: dto.notes,
      favorite: dto.favorite,
      editionKey: dto.editionKey,
      referencePageCount: dto.referencePageCount,
      ...(dto.status === BookStatus.READ && dto.referencePageCount
        ? {
            currentPage: dto.referencePageCount,
            readingBaselinePage: dto.referencePageCount,
          }
        : {}),
    };
    let entry = await retryAfterUniqueRace(() =>
      this.prisma.bookEntry.upsert({
        where: { userId_bookItemId: { userId, bookItemId: bookItem.id } },
        update: changes,
        create: { userId, bookItemId: bookItem.id, ...changes },
        include: ENTRY_INCLUDE,
      }),
    );

    entry.finishedAt = await this.readings.syncFinishedAt(userId, bookItem.id);
    const statusReading =
      dto.status &&
      before?.status !== dto.status &&
      (before !== null || dto.status !== BookStatus.TO_READ)
        ? await this.readings.syncReadingStatus(entry.id, dto.status)
        : null;

    if (statusReading) {
      entry = await this.prisma.bookEntry.findUniqueOrThrow({
        where: { id: entry.id },
        include: ENTRY_INCLUDE,
      });
    }

    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.BOOKS,
        targetType: WorkTargetType.BOOK,
        targetId: bookItem.id,
      },
      before,
      entry,
    );

    if (before === null) {
      const count = await this.prisma.bookEntry.count({ where: { userId } });
      await this.eventBus.emitAsync(
        EntryAddedEvent.NAME,
        new EntryAddedEvent(userId, Domain.BOOKS, entry.id, count === 1),
      );
    }

    if (
      statusReading &&
      (await this.readings.publishCycleCompletion(
        userId,
        entry.bookItemId,
        before?.status,
        entry.status,
        statusReading,
      ))
    ) {
      await this.milestones.publishFinish(
        userId,
        entry.bookItemId,
        statusReading.finishedAt,
      );
    }

    if (dto.rating !== undefined) {
      await this.reviews.setRating(
        userId,
        WorkTargetType.BOOK,
        bookItem.id,
        dto.rating,
      );
    }

    // add_title/mark_complete are two of the onboarding checklist's steps
    // (see OnboardingService) — pushed unconditionally rather than checking
    // whether onboarding is even still in progress first, since that check
    // would cost as much as the emit is worth avoiding.
    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.reviews.getRating(userId, WorkTargetType.BOOK, bookItem.id),
    );
  }

  async listEntries(
    userId: string,
    filters: BookListFilters,
  ): Promise<PagedResult<BookEntryResponseDto>> {
    const where = this.entryWhere(userId, filters);
    const ratingsOf = (bookItemIds: string[]) =>
      this.reviews.getRatings(userId, WorkTargetType.BOOK, bookItemIds);

    return listEntryPage(filters, {
      sortKeys: BOOK_SORT_KEYS,
      defaultSort: "added",
      compare: compareBookEntries,
      sqlSorts: BOOK_SQL_SORTS,
      sqlPage: async (orderBy, skip, take) => {
        const [page, total] = await Promise.all([
          this.prisma.bookEntry.findMany({
            where,
            orderBy: [...orderBy, ...RECENTLY_UPDATED_FIRST],
            skip,
            take,
            select: { id: true },
          }),
          this.prisma.bookEntry.count({ where }),
        ]);
        return { ids: page.map((e) => e.id), total };
      },
      rows: async (sort) => {
        const rows = await this.prisma.bookEntry.findMany({
          where,
          orderBy: RECENTLY_UPDATED_FIRST,
          select: BOOK_ROW_SELECT,
        });
        const ratings =
          sort === "rating"
            ? await ratingsOf(rows.map((r) => r.bookItemId))
            : new Map<string, number>();
        return rows.map((r) => ({
          id: r.id,
          status: r.status,
          rating: ratings.get(r.bookItemId) ?? null,
          currentPage: r.currentPage,
          startedAt: r.startedAt?.toISOString() ?? null,
          finishedAt: r.finishedAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
          book: {
            title: r.bookItem.title,
            authors: r.bookItem.authors,
            pageCount: r.bookItem.pageCount,
            releaseDate: r.bookItem.releaseDate?.toISOString() ?? null,
          },
        }));
      },
      load: async (ids) => {
        const entries = await this.prisma.bookEntry.findMany({
          where: { id: { in: ids } },
          include: ENTRY_INCLUDE,
        });
        const ratings = await ratingsOf(entries.map((e) => e.bookItemId));
        return entries.map((e) =>
          toEntryDto(e, ratings.get(e.bookItemId) ?? null),
        );
      },
    });
  }

  /**
   * Pages left to read among the entries the list would show under the same
   * filters (UX-02). A book with no known page count is left out of the
   * total, and `counted` says so.
   */
  async getPile(
    userId: string,
    filters: BookListFilters,
  ): Promise<PileSummaryResponseDto> {
    const entries = await this.prisma.bookEntry.findMany({
      where: {
        AND: [
          this.entryWhere(userId, filters),
          { status: { in: [...BOOK_PILE_STATUSES] } },
        ],
      },
      select: {
        currentPage: true,
        bookItem: { select: { pageCount: true } },
      },
    });
    return summarizePile(
      "PAGES",
      entries.map((e) => bookPileItem(e.bookItem.pageCount, e.currentPage)),
    );
  }

  /**
   * How many entries each status pill stands for under the list's other
   * filters. A paused one counts as in progress too, as it filters.
   */
  async countStatuses(
    userId: string,
    filters: BookListFilters,
  ): Promise<EntryStatusCountResponseDto[]> {
    const where = this.entryWhere(userId, { ...filters, statuses: [] });
    const [byStatus, paused] = await Promise.all([
      this.prisma.bookEntry.groupBy({ by: ["status"], where, _count: true }),
      this.prisma.bookEntry.count({
        where: {
          AND: [where, pausedStatusClause(BookStatus.READING, new Date())],
        },
      }),
    ]);
    return [
      ...byStatus.map((row) => ({ status: row.status, count: row._count })),
      { status: SESSION_FILTER_PAUSED, count: paused },
    ];
  }

  /**
   * Applies one change to every targeted entry, each through updateEntry
   * (or the list's addItem), so the side effects match a single update's.
   */
  async bulkUpdate(
    userId: string,
    dto: BulkUpdateBookEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkUpdate(dto);
    const batchQuery = filterBatchQuery(dto);
    const rows = await this.prisma.bookEntry.findMany({
      where: this.bulkWhere(userId, dto),
      orderBy: batchQuery?.orderBy ?? RECENTLY_UPDATED_FIRST,
      take: batchQuery?.take,
      select: {
        id: true,
        bookItemId: true,
        status: true,
        favorite: true,
        ownershipStatus: true,
        ownershipSource: true,
      },
    });
    const { batch: entries, next } = splitBatch(rows, dto);
    const result = await applyBulkUpdate(
      entries.map((e) => ({ ...e, itemId: e.bookItemId })),
      dto,
      {
        update: (id, patch) =>
          this.updateEntry(userId, id, patch as UpdateBookEntryDto),
        addToList: (itemId, listId) =>
          addToList(this.lists, userId, listId, "BOOK", itemId),
      },
    );
    return { ...result, next };
  }

  /** Removes every targeted entry, each through deleteEntry. */
  async bulkDelete(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    assertBulkTarget(target);
    const rows = await this.prisma.bookEntry.findMany({
      where: this.bulkWhere(userId, target),
      ...filterBatchQuery(target),
      select: { id: true },
    });
    const { batch, next } = splitBatch(rows, target);
    const result = await applyToEntries(batch, async (e) => {
      await this.deleteEntry(userId, e.id);
      return true;
    });
    return { ...result, next };
  }

  private bulkWhere(
    userId: string,
    target: BulkEntriesTargetBody,
  ): Prisma.BookEntryWhereInput {
    return target.filters
      ? { AND: [this.entryWhere(userId, target.filters), afterCursor(target)] }
      : { userId, id: { in: target.ids ?? [] } };
  }

  private entryWhere(
    userId: string,
    filters: BookListFilters,
  ): Prisma.BookEntryWhereInput {
    const q = searchTerm(filters);
    const statuses = parseEnumList(
      filters.statuses ?? [],
      [...Object.values(BookStatus), SESSION_FILTER_PAUSED],
      "status",
    );
    const persistedStatuses = statuses.filter(
      (status) => status !== SESSION_FILTER_PAUSED,
    ) as DbBookStatus[];
    const statusFilters: Prisma.BookEntryWhereInput[] = [];

    if (persistedStatuses.length > 0) {
      statusFilters.push({ status: { in: persistedStatuses } });
    }

    if (statuses.includes(SESSION_FILTER_PAUSED)) {
      statusFilters.push(pausedStatusClause(BookStatus.READING, new Date()));
    }

    return {
      userId,
      AND: statusFilters.length > 0 ? [{ OR: statusFilters }] : undefined,
      favorite: filters.favorite ? true : undefined,
      ...loanWhere(filters.loan),
      bookItem:
        q || filters.freeToRead
          ? {
              title: q ? titleContains(q) : undefined,
              readOnlineUrl: filters.freeToRead ? { not: null } : undefined,
            }
          : undefined,
    };
  }

  async getEntry(
    userId: string,
    entryId: string,
  ): Promise<BookEntryResponseDto> {
    const entry = await assertEntryOwnership(userId, () =>
      this.prisma.bookEntry.findUnique({
        where: { id: entryId },
        include: ENTRY_INCLUDE,
      }),
    );
    return toEntryDto(
      entry,
      await this.reviews.getRating(
        userId,
        WorkTargetType.BOOK,
        entry.bookItemId,
      ),
    );
  }

  async updateEntry(
    userId: string,
    entryId: string,
    dto: UpdateBookEntryDto,
  ): Promise<BookEntryResponseDto> {
    const before = await this.assertEntryOwnership(userId, entryId);
    const pageCount = dto.referencePageCount ?? before.referencePageCount;

    // Only a page that changed: a client echoing back an entry already past
    // its count (nothing capped it before) can still edit the rest.
    if (
      dto.currentPage !== undefined &&
      dto.currentPage !== before.currentPage &&
      pageCount !== null &&
      dto.currentPage > pageCount
    ) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
      );
    }

    const typedFinish = typedFinishOf(dto.finishedAt, before.finishedAt);
    const completedReading =
      dto.status && before?.status !== dto.status
        ? await this.readings.syncReadingStatus(
            entryId,
            dto.status,
            typedFinish,
          )
        : null;
    const correctedPage =
      dto.status === BookStatus.READ
        ? completedReading?.currentPage
        : undefined;

    const entry = await this.prisma.bookEntry.update({
      where: { id: entryId },
      data: {
        status: dto.status,
        notes: dto.notes,
        favorite: dto.favorite,
        currentPage: dto.currentPage ?? correctedPage,
        readingBaselinePage: dto.currentPage ?? correctedPage,
        editionKey: dto.editionKey,
        referencePageCount: dto.referencePageCount,
        startedAt:
          dto.startedAt === undefined ? undefined : toDateOrNull(dto.startedAt),
        finishedAt:
          dto.finishedAt === undefined
            ? dto.status === BookStatus.READ && before?.finishedAt === null
              ? new Date()
              : undefined
            : toDateOrNull(dto.finishedAt),
        ownershipStatus: dto.ownershipStatus,
        ownershipSource: ownershipSourceUpdate(before.ownershipStatus, dto),
        ...loanUpdate(before, dto),
      },
      include: ENTRY_INCLUDE,
    });

    if (dto.currentPage !== undefined && entry.status === BookStatus.READING) {
      entry.currentPage = await this.readings.moveActiveReadingTo(
        entryId,
        dto.currentPage,
      );
    }

    // The finish of a book already read, corrected: its reading follows, or
    // it would keep counting for the year it was marked read in.
    if (typedFinish && !completedReading && entry.status === BookStatus.READ) {
      await this.readings.moveLatestFinish(entryId, typedFinish);
    }

    await publishStatusChange(
      this.eventBus,
      {
        userId,
        domain: Domain.BOOKS,
        targetType: WorkTargetType.BOOK,
        targetId: entry.bookItemId,
      },
      before,
      entry,
    );

    if (
      completedReading &&
      (await this.readings.publishCycleCompletion(
        userId,
        entry.bookItemId,
        before?.status,
        entry.status,
        completedReading,
      ))
    ) {
      await this.milestones.publishFinish(
        userId,
        entry.bookItemId,
        completedReading.finishedAt,
      );
    }

    if (dto.rating !== undefined) {
      await this.reviews.setRating(
        userId,
        WorkTargetType.BOOK,
        entry.bookItemId,
        dto.rating,
      );
    }

    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return toEntryDto(
      entry,
      await this.reviews.getRating(
        userId,
        WorkTargetType.BOOK,
        entry.bookItemId,
      ),
    );
  }

  /** Reviews and comments target the work, not the entry: cleaned up here. */
  async deleteEntry(userId: string, entryId: string): Promise<void> {
    const entry = await this.assertEntryOwnership(userId, entryId);

    // Loaded before the transaction because readings cascade with the entry.
    const readings = await this.prisma.bookReading.findMany({
      where: { bookEntryId: entryId },
      select: { id: true },
    });
    const sessions = await this.prisma.bookSession.findMany({
      where: { bookEntryId: entryId },
      select: { id: true, createdAt: true },
    });
    // Same reason: the transaction below deletes this Review outright (not
    // via ReviewService, which handles its own XP revocation) —
    // WORK_RATED/REVIEW_WRITTEN/REVIEW_DETAILED would otherwise linger
    // until the next nightly reconciliation.
    const reviews = await this.prisma.review.findMany({
      where: { userId, targetId: entry.bookItemId },
      select: { id: true },
    });

    await this.prisma.$transaction([
      ...polymorphicTargetCleanup(
        this.prisma,
        userId,
        [WorkTargetType.BOOK],
        [entry.bookItemId],
      ),
      this.prisma.bookEntry.delete({ where: { id: entryId } }),
    ]);

    await this.eventBus.emitAsync(
      EntryRemovedEvent.NAME,
      new EntryRemovedEvent(userId, Domain.BOOKS, entryId, [
        { model: "BookReading", ids: readings.map((reading) => reading.id) },
        { model: "Review", ids: reviews.map((r) => r.id) },
      ]),
    );

    for (const session of sessions) {
      await this.eventBus.emitAsync(
        SessionRemovedEvent.NAME,
        new SessionRemovedEvent(
          userId,
          { model: "BookSession", id: session.id },
          session.createdAt,
        ),
      );
    }
  }

  /**
   * Book detail page: catalogue metadata + the user's library state in one
   * call. Served from the cache when the book is already persisted, otherwise
   * fetched live (persisting nothing — a previewed book must not enter the
   * on-demand cache).
   */
  async getBookDetail(
    userId: string,
    source: BookSource,
    sourceId: string,
    lang?: string,
    editionKey?: string,
  ): Promise<BookDetailResponseDto> {
    const details = await this.bookItemService.getLiveDetails(
      source,
      sourceId,
      lang,
      editionKey,
    );
    const allowAdult = await this.ageGate.allowsAdultContent(userId);
    this.ageGate.assertAdultAllowed(details.isAdult, allowAdult);

    details.sameAuthorBooks = filterAdultContent(
      details.sameAuthorBooks,
      allowAdult,
    );

    const ref = await this.prisma.bookExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
    });

    return {
      ...details,
      commentTargetId: ref?.bookItemId ?? null,
      entry: ref ? await this.entryFor(userId, ref.bookItemId) : null,
    };
  }

  /**
   * The page's first paint for a book the instance already stores, without
   * calling Open Library: what only the catalogue gives (editions, ratings,
   * same-author books…) stays empty until getBookDetail answers. Null when
   * nobody tracks the book, or when it's an 18+ title the account can't see
   * (getBookDetail says why).
   */
  async getStoredBookDetail(
    userId: string,
    source: BookSource,
    sourceId: string,
  ): Promise<BookDetailResponseDto | null> {
    const ref = await this.prisma.bookExternalId.findUnique({
      where: { source_externalId: { source, externalId: sourceId } },
      include: { bookItem: true },
    });
    if (!ref) return null;

    const item = ref.bookItem;

    if (item.isAdult && !(await this.ageGate.allowsAdultContent(userId))) {
      return null;
    }

    return {
      source,
      sourceId,
      title: item.title,
      authors: item.authors,
      year: item.releaseDate?.getUTCFullYear() ?? null,
      coverUrl: item.coverUrl,
      isAdult: item.isAdult,
      authorRefs: [],
      overview: item.overview,
      subtitle: null,
      publisher: null,
      genres: item.genres,
      pageCount: item.pageCount,
      editionKey: null,
      releaseDate: item.releaseDate ? utcDateKey(item.releaseDate) : null,
      website: null,
      sameAuthorBooks: [],
      ratings: [],
      editionCount: null,
      isbn: item.isbn,
      series: null,
      seriesKey: item.seriesKey,
      language: null,
      firstSentence: null,
      readOnlineUrl: null,
      externalLinks: [],
      commentTargetId: item.id,
      entry: await this.entryFor(userId, item.id),
    };
  }

  private async entryFor(
    userId: string,
    bookItemId: string,
  ): Promise<BookEntryResponseDto | null> {
    const entryRow = await this.prisma.bookEntry.findUnique({
      where: { userId_bookItemId: { userId, bookItemId } },
      include: ENTRY_INCLUDE,
    });
    if (!entryRow) return null;

    return toEntryDto(
      entryRow,
      await this.reviews.getRating(userId, WorkTargetType.BOOK, bookItemId),
    );
  }

  private assertEntryOwnership(userId: string, entryId: string) {
    return assertEntryOwnership(userId, () =>
      this.prisma.bookEntry.findUnique({
        where: { id: entryId },
        include: LOAN_INCLUDE,
      }),
    );
  }
}
