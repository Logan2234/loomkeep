import {
  BOOK_SORT_KEYS,
  type PagedResult,
  SESSION_FILTER_PAUSED,
} from "@loomkeep/shared/contracts";
import { BookStatus, WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ReviewService } from "../reviews/review.service";
import type { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import type { PileSummaryResponseDto } from "../work/dto/pile-summary-response.dto";
import {
  assertEntryOwnership,
  listEntryPage,
  pausedStatusClause,
  RECENTLY_UPDATED_FIRST,
} from "../work/entry-lifecycle.util";
import {
  BOOK_PILE_STATUSES,
  bookPileItem,
  summarizePile,
} from "../work/pile.util";
import {
  BOOK_ROW_SELECT,
  BOOK_SQL_SORTS,
  bookEntryWhere,
  type BookListFilters,
  compareBookEntries,
} from "./book-browse.util";
import { ENTRY_INCLUDE, toEntryDto } from "./book-entry.mapper";
import type { BookEntryResponseDto } from "./dto/book-entry-response.dto";

/**
 * Reads a user's book library: the list, its header's pile and its status counts.
 * BookLibraryService writes to it.
 */
@Injectable()
export class BookBrowseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewService,
  ) {}

  async listEntries(
    userId: string,
    filters: BookListFilters,
  ): Promise<PagedResult<BookEntryResponseDto>> {
    const where = bookEntryWhere(userId, filters);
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
          bookEntryWhere(userId, filters),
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
    const where = bookEntryWhere(userId, { ...filters, statuses: [] });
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
}
