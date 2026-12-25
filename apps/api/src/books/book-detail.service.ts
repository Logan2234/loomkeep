import { type BookSource, WorkTargetType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { utcDateKey } from "../common/date.util";
import { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import { AgeGateService } from "../users/age-gate.service";
import { filterAdultContent } from "../users/age.util";
import { ENTRY_INCLUDE, toEntryDto } from "./book-entry.mapper";
import { BookItemService } from "./book-item.service";
import type { BookDetailResponseDto } from "./dto/book-detail-response.dto";
import type { BookEntryResponseDto } from "./dto/book-entry-response.dto";

/**
 * The book page: the catalogue's details and the user's entry in one call.
 */
@Injectable()
export class BookDetailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookItemService: BookItemService,
    private readonly ageGate: AgeGateService,
    private readonly ratings: RatingService,
  ) {}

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
      await this.ratings.getRating(userId, WorkTargetType.BOOK, bookItemId),
    );
  }
}
