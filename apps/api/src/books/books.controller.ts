import { ErrorCode } from "@loomkeep/shared/catalog";
import type { PagedResult } from "@loomkeep/shared/contracts";
import { LIBRARY_SAGA_SORTS } from "@loomkeep/shared/contracts";
import { BookSource, Domain } from "@loomkeep/shared/enums";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { AppException } from "../common/app.exception";
import { PagedResponseDto } from "../common/dto/paged-response.dto";
import { safeLang } from "../common/locale.util";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { parseEnumParam } from "../common/parse-enum-param.util";
import { PileSummaryResponseDto } from "../stats/dto/pile-summary-response.dto";
import { AgeGateService } from "../users/age-gate.service";
import { filterAdultContent } from "../users/age.util";
import { DomainGated } from "../users/domain-gate.guard";
import {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import { parseListEntriesQuery } from "../work/entry-lifecycle.util";
import { BookItemService } from "./book-item.service";
import { BookLibraryService } from "./book-library.service";
import { BookSagaService } from "./book-saga.service";
import { BookSessionService } from "./book-session.service";
import {
  BookDetailResponseDto,
  StoredBookDetailResponseDto,
} from "./dto/book-detail-response.dto";
import { BookEditionResponseDto } from "./dto/book-edition-response.dto";
import { BookEntryResponseDto } from "./dto/book-entry-response.dto";
import {
  BookSagaLookupResponseDto,
  LibraryBookSagasResponseDto,
} from "./dto/book-saga-response.dto";
import { BookSearchResponseDto } from "./dto/book-search-response.dto";
import {
  BookSessionMutationResponseDto,
  BookSessionSummaryResponseDto,
} from "./dto/book-session-response.dto";
import { BulkUpdateBookEntriesBody } from "./dto/bulk-update-book-entries.dto";
import { CreateBookSessionDto } from "./dto/create-book-session.dto";
import { ReadingGoalResponseDto } from "./dto/reading-goal-response.dto";
import { UpdateBookEntryDto } from "./dto/update-book-entry.dto";
import { UpdateBookSessionDto } from "./dto/update-book-session.dto";
import { UpsertBookEntryDto } from "./dto/upsert-book-entry.dto";
import { UpsertReadingGoalDto } from "./dto/upsert-reading-goal.dto";

@DomainGated(Domain.BOOKS)
@Controller("books")
export class BooksController {
  constructor(
    private readonly bookItemService: BookItemService,
    private readonly bookLibraryService: BookLibraryService,
    private readonly bookSagaService: BookSagaService,
    private readonly bookSessionService: BookSessionService,
    private readonly ageGate: AgeGateService,
  ) {}

  /**
   * Live catalogue search (Open Library). `lang`: the client's active UI
   * locale, so results (and, on the detail page below, the description) come
   * back in that language when Open Library has an edition for it.
   */
  @Get("search")
  @ApiOkResponse({ type: BookSearchResponseDto })
  async search(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
    @Query("lang") lang?: string,
  ): Promise<BookSearchResponseDto> {
    const query = q?.trim();

    if (!query) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.CatalogSearchQueryRequired,
      );
    }

    const [results, allowAdult] = await Promise.all([
      this.bookItemService.search(query, safeLang(lang)),
      this.ageGate.allowsAdultContent(user.sub),
    ]);
    return { results: filterAdultContent(results, allowAdult) };
  }

  @Get("entries/:id/sessions")
  @ApiOkResponse({ type: BookSessionSummaryResponseDto })
  listSessions(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Query("page") page?: string,
  ): Promise<BookSessionSummaryResponseDto> {
    return this.bookSessionService.list(
      user.sub,
      entryId,
      parsePageQuery(page, undefined, DEFAULT_PAGE_SIZE).page,
    );
  }

  @Post("entries/:id/sessions")
  @ApiCreatedResponse({ type: BookSessionMutationResponseDto })
  createSession(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Body() dto: CreateBookSessionDto,
  ): Promise<BookSessionMutationResponseDto> {
    return this.bookSessionService.create(user.sub, entryId, dto);
  }

  @Patch("sessions/:id")
  @ApiOkResponse({ type: BookSessionMutationResponseDto })
  updateSession(
    @CurrentUser() user: JwtPayload,
    @Param("id") sessionId: string,
    @Body() dto: UpdateBookSessionDto,
  ): Promise<BookSessionMutationResponseDto> {
    return this.bookSessionService.update(user.sub, sessionId, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("sessions/:id")
  async deleteSession(
    @CurrentUser() user: JwtPayload,
    @Param("id") sessionId: string,
  ): Promise<void> {
    await this.bookSessionService.delete(user.sub, sessionId);
  }

  @Get()
  @ApiOkResponse({ type: PagedResponseDto(BookEntryResponseDto) })
  async listEntries(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
    @Query("favorite") favorite?: string,
    @Query("status") status?: string | string[],
    @Query("sort") sort?: string,
    @Query("order") order?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("lang") lang?: string,
    @Query("free") free?: string,
    @Query("loan") loan?: string,
  ): Promise<PagedResult<BookEntryResponseDto>> {
    return this.bookLibraryService.listEntries(user.sub, {
      ...parseListEntriesQuery({
        q,
        favorite,
        status,
        sort,
        order,
        page,
        limit,
        lang,
        loan,
      }),
      freeToRead: free === "true",
    });
  }

  /** What's left in the pile among the entries the list shows under the same filters. */
  /** The reader's book series: started, then finished. */
  @Get("sagas")
  @ApiOkResponse({ type: LibraryBookSagasResponseDto })
  async listSagas(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
    @Query("sort") sort?: string,
    @Query("order") order?: string,
    @Query("lang") lang?: string,
  ): Promise<LibraryBookSagasResponseDto> {
    return this.bookSagaService.listSagas(user.sub, {
      q,
      sort: LIBRARY_SAGA_SORTS.find((s) => s === sort),
      order: order === "asc" ? "asc" : "desc",
      lang: safeLang(lang),
    });
  }

  /** A series' numbered volumes, each with the reader's status. */
  @Get("series/:seriesKey")
  @ApiOkResponse({ type: BookSagaLookupResponseDto })
  async getSeries(
    @CurrentUser() user: JwtPayload,
    @Param("seriesKey") seriesKey: string,
    @Query("lang") lang?: string,
  ): Promise<BookSagaLookupResponseDto> {
    return {
      saga: await this.bookSagaService.getSaga(
        user.sub,
        seriesKey,
        safeLang(lang),
      ),
    };
  }

  @Get("pile")
  @ApiOkResponse({ type: PileSummaryResponseDto })
  async getPile(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
    @Query("favorite") favorite?: string,
    @Query("status") status?: string | string[],
    @Query("lang") lang?: string,
    @Query("free") free?: string,
    @Query("loan") loan?: string,
  ): Promise<PileSummaryResponseDto> {
    return this.bookLibraryService.getPile(user.sub, {
      ...parseListEntriesQuery({ q, favorite, status, lang, loan }),
      freeToRead: free === "true",
    });
  }

  /** How many entries each status holds under the list's other filters. */
  @Get("status-counts")
  @ApiOkResponse({ type: EntryStatusCountResponseDto, isArray: true })
  async countStatuses(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
    @Query("favorite") favorite?: string,
    @Query("lang") lang?: string,
    @Query("free") free?: string,
    @Query("loan") loan?: string,
  ): Promise<EntryStatusCountResponseDto[]> {
    return this.bookLibraryService.countStatuses(user.sub, {
      ...parseListEntriesQuery({ q, favorite, lang, loan }),
      freeToRead: free === "true",
    });
  }

  @Put()
  @ApiOkResponse({ type: BookEntryResponseDto })
  upsertEntry(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpsertBookEntryDto,
  ): Promise<BookEntryResponseDto> {
    return this.bookLibraryService.upsertEntry(user.sub, dto);
  }

  @Get("entries/:id")
  @ApiOkResponse({ type: BookEntryResponseDto })
  getEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<BookEntryResponseDto> {
    return this.bookLibraryService.getEntry(user.sub, entryId);
  }

  @Patch("entries/:id")
  @ApiOkResponse({ type: BookEntryResponseDto })
  updateEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Body() dto: UpdateBookEntryDto,
  ): Promise<BookEntryResponseDto> {
    return this.bookLibraryService.updateEntry(user.sub, entryId, dto);
  }

  /** One change applied to many entries (UX-04), with a single update's side effects on each. */
  @HttpCode(HttpStatus.OK)
  @Post("entries/bulk")
  @ApiOkResponse({ type: BulkEntriesResultResponseDto })
  async bulkUpdate(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkUpdateBookEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return this.bookLibraryService.bulkUpdate(user.sub, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post("entries/bulk-delete")
  @ApiOkResponse({ type: BulkEntriesResultResponseDto })
  async bulkDelete(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return this.bookLibraryService.bulkDelete(user.sub, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("entries/:id")
  async deleteEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<void> {
    await this.bookLibraryService.deleteEntry(user.sub, entryId);
  }

  /** The current user's reading goal for `year` (defaults to this year) + progress. */
  @Get("reading-goal")
  @ApiOkResponse({ type: ReadingGoalResponseDto })
  getReadingGoal(
    @CurrentUser() user: JwtPayload,
    @Query("year") year?: string,
  ): Promise<ReadingGoalResponseDto> {
    return this.bookLibraryService.getReadingGoal(
      user.sub,
      year ? Number(year) : new Date().getFullYear(),
    );
  }

  @Put("reading-goal")
  @ApiOkResponse({ type: ReadingGoalResponseDto })
  upsertReadingGoal(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpsertReadingGoalDto,
  ): Promise<ReadingGoalResponseDto> {
    return this.bookLibraryService.upsertReadingGoal(user.sub, dto);
  }

  /**
   * The distinct editions (by language) available for the manual selector.
   * `lang`: the client's active UI locale — each edition's `language` is
   * translated into it.
   */
  @Get(":source/:sourceId/editions")
  @ApiOkResponse({ type: [BookEditionResponseDto] })
  async getBookEditions(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
    @Query("lang") lang?: string,
  ): Promise<BookEditionResponseDto[]> {
    return this.bookItemService.getEditions(
      parseBookSource(sourceParam),
      sourceId,
      safeLang(lang),
    );
  }

  /** The page's first paint, from the stored book alone (no Open Library call). */
  @Get(":source/:sourceId/stored")
  @ApiOkResponse({ type: StoredBookDetailResponseDto })
  async getStoredBookDetail(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<StoredBookDetailResponseDto> {
    return {
      detail: await this.bookLibraryService.getStoredBookDetail(
        user.sub,
        parseBookSource(sourceParam),
        sourceId,
      ),
    };
  }

  /**
   * Book detail page: catalogue metadata + the user's library state.
   * `edition`: an id from `getBookEditions()`, to view that edition manually
   * instead of the one `lang` would auto-pick.
   */
  @Get(":source/:sourceId")
  @ApiOkResponse({ type: BookDetailResponseDto })
  getBookDetail(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
    @Query("lang") lang?: string,
    @Query("edition") edition?: string,
  ): Promise<BookDetailResponseDto> {
    return this.bookLibraryService.getBookDetail(
      user.sub,
      parseBookSource(sourceParam),
      sourceId,
      safeLang(lang),
      edition,
    );
  }
}

function parseBookSource(value: string): BookSource {
  return parseEnumParam(value, [BookSource.OPEN_LIBRARY], "book source");
}
