import { ErrorCode } from "@loomkeep/shared/catalog";
import type { PagedResult } from "@loomkeep/shared/contracts";
import { LIBRARY_SAGA_SORTS } from "@loomkeep/shared/contracts";
import { Domain, GameSource } from "@loomkeep/shared/enums";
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
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { parseEnumParam } from "../common/parse-enum-param.util";
import { toQueryArray } from "../common/query-array.util";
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
import { BulkUpdateGameEntriesBody } from "./dto/bulk-update-game-entries.dto";
import { CreateGameSessionDto } from "./dto/create-game-session.dto";
import {
  GameDetailResponseDto,
  StoredGameDetailResponseDto,
} from "./dto/game-detail-response.dto";
import { GameEntryResponseDto } from "./dto/game-entry-response.dto";
import { GameEntryAddonResponseDto } from "./dto/game-related-response.dto";
import {
  GameSagaLookupResponseDto,
  LibraryGameSagasResponseDto,
} from "./dto/game-saga-response.dto";
import { GameSearchResponseDto } from "./dto/game-search-response.dto";
import {
  GameSessionMutationResponseDto,
  GameSessionSummaryResponseDto,
} from "./dto/game-session-response.dto";
import { SetGameEntryAddonDto } from "./dto/set-game-entry-addon.dto";
import { UpdateGameEntryDto } from "./dto/update-game-entry.dto";
import { UpdateGameSessionDto } from "./dto/update-game-session.dto";
import { UpsertGameEntryDto } from "./dto/upsert-game-entry.dto";
import { GameEntryAddonService } from "./game-entry-addon.service";
import { GameItemService } from "./game-item.service";
import { GameLibraryService } from "./game-library.service";
import { GameSagaService } from "./game-saga.service";
import { GameSessionService } from "./game-session.service";

@DomainGated(Domain.GAMES)
@Controller("games")
export class GamesController {
  constructor(
    private readonly gameItemService: GameItemService,
    private readonly gameLibraryService: GameLibraryService,
    private readonly gameSessionService: GameSessionService,
    private readonly ageGate: AgeGateService,
    private readonly gameSagaService: GameSagaService,
    private readonly gameEntryAddonService: GameEntryAddonService,
  ) {}

  /**
   * Live catalogue search (IGDB). Nothing is persisted. 18+ titles are stripped
   * unless the account opted in and is confirmed 18+.
   */
  @Get("search")
  @ApiOkResponse({ type: GameSearchResponseDto })
  async search(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
  ): Promise<GameSearchResponseDto> {
    const query = q?.trim();

    if (!query) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.CatalogSearchQueryRequired,
      );
    }

    const [results, allowAdult] = await Promise.all([
      this.gameItemService.providerFor().search(query),
      this.ageGate.allowsAdultContent(user.sub),
    ]);
    return { results: filterAdultContent(results, allowAdult) };
  }

  @Get("entries/:id/sessions")
  @ApiOkResponse({ type: GameSessionSummaryResponseDto })
  listSessions(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Query("page") page?: string,
  ): Promise<GameSessionSummaryResponseDto> {
    return this.gameSessionService.list(
      user.sub,
      entryId,
      parsePageQuery(page, undefined, DEFAULT_PAGE_SIZE).page,
    );
  }

  @Post("entries/:id/sessions")
  @ApiCreatedResponse({ type: GameSessionMutationResponseDto })
  createSession(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Body() dto: CreateGameSessionDto,
  ): Promise<GameSessionMutationResponseDto> {
    return this.gameSessionService.create(user.sub, entryId, dto);
  }

  /** The add-ons of the entry's game the player owns (CRE-10). */
  @Get("entries/:id/addons")
  @ApiOkResponse({ type: [GameEntryAddonResponseDto] })
  listAddons(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<GameEntryAddonResponseDto[]> {
    return this.gameEntryAddonService.list(user.sub, entryId);
  }

  /** Marks an add-on owned, and finished or not. */
  @Put("entries/:id/addons/:sourceId")
  @ApiOkResponse({ type: GameEntryAddonResponseDto })
  setAddon(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Param("sourceId") sourceId: string,
    @Body() dto: SetGameEntryAddonDto,
  ): Promise<GameEntryAddonResponseDto> {
    return this.gameEntryAddonService.set(user.sub, entryId, sourceId, dto);
  }

  /** The player no longer owns this add-on. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("entries/:id/addons/:sourceId")
  async removeAddon(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Param("sourceId") sourceId: string,
  ): Promise<void> {
    await this.gameEntryAddonService.remove(user.sub, entryId, sourceId);
  }

  @Patch("sessions/:id")
  @ApiOkResponse({ type: GameSessionMutationResponseDto })
  updateSession(
    @CurrentUser() user: JwtPayload,
    @Param("id") sessionId: string,
    @Body() dto: UpdateGameSessionDto,
  ): Promise<GameSessionMutationResponseDto> {
    return this.gameSessionService.update(user.sub, sessionId, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("sessions/:id")
  async deleteSession(
    @CurrentUser() user: JwtPayload,
    @Param("id") sessionId: string,
  ): Promise<void> {
    await this.gameSessionService.delete(user.sub, sessionId);
  }

  @Get()
  @ApiOkResponse({ type: PagedResponseDto(GameEntryResponseDto) })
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
    @Query("platform") platform?: string | string[],
    @Query("loan") loan?: string,
  ): Promise<PagedResult<GameEntryResponseDto>> {
    return this.gameLibraryService.listEntries(user.sub, {
      platforms: toQueryArray(platform),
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
    });
  }

  /** The player's series: in progress, waiting on an announced game, finished. */
  @Get("sagas")
  @ApiOkResponse({ type: LibraryGameSagasResponseDto })
  async listSagas(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
    @Query("sort") sort?: string,
    @Query("order") order?: string,
  ): Promise<LibraryGameSagasResponseDto> {
    return this.gameSagaService.listSagas(user.sub, {
      q,
      sort: LIBRARY_SAGA_SORTS.find((s) => s === sort),
      order: order === "asc" ? "asc" : "desc",
    });
  }

  /** What's left in the pile among the entries the list shows under the same filters. */
  @Get("pile")
  @ApiOkResponse({ type: PileSummaryResponseDto })
  async getPile(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
    @Query("favorite") favorite?: string,
    @Query("status") status?: string | string[],
    @Query("lang") lang?: string,
    @Query("platform") platform?: string | string[],
    @Query("loan") loan?: string,
  ): Promise<PileSummaryResponseDto> {
    return this.gameLibraryService.getPile(user.sub, {
      platforms: toQueryArray(platform),
      ...parseListEntriesQuery({ q, favorite, status, lang, loan }),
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
    @Query("platform") platform?: string | string[],
    @Query("loan") loan?: string,
  ): Promise<EntryStatusCountResponseDto[]> {
    return this.gameLibraryService.countStatuses(user.sub, {
      platforms: toQueryArray(platform),
      ...parseListEntriesQuery({ q, favorite, lang, loan }),
    });
  }

  /** The platforms the user plays on, for the library's platform filter. */
  @Get("platforms")
  @ApiOkResponse({ type: [String] })
  async listPlatforms(@CurrentUser() user: JwtPayload): Promise<string[]> {
    return this.gameLibraryService.listPlatforms(user.sub);
  }

  @Put()
  @ApiOkResponse({ type: GameEntryResponseDto })
  upsertEntry(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpsertGameEntryDto,
  ): Promise<GameEntryResponseDto> {
    return this.gameLibraryService.upsertEntry(user.sub, dto);
  }

  @Get("entries/:id")
  @ApiOkResponse({ type: GameEntryResponseDto })
  getEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<GameEntryResponseDto> {
    return this.gameLibraryService.getEntry(user.sub, entryId);
  }

  @Patch("entries/:id")
  @ApiOkResponse({ type: GameEntryResponseDto })
  updateEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Body() dto: UpdateGameEntryDto,
  ): Promise<GameEntryResponseDto> {
    return this.gameLibraryService.updateEntry(user.sub, entryId, dto);
  }

  /** One change applied to many entries (UX-04), with a single update's side effects on each. */
  @HttpCode(HttpStatus.OK)
  @Post("entries/bulk")
  @ApiOkResponse({ type: BulkEntriesResultResponseDto })
  async bulkUpdate(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkUpdateGameEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return this.gameLibraryService.bulkUpdate(user.sub, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post("entries/bulk-delete")
  @ApiOkResponse({ type: BulkEntriesResultResponseDto })
  async bulkDelete(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return this.gameLibraryService.bulkDelete(user.sub, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("entries/:id")
  async deleteEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<void> {
    await this.gameLibraryService.deleteEntry(user.sub, entryId);
  }

  /** The series a game is a main game of, each game with the player's status. */
  @Get(":source/:sourceId/saga")
  @ApiOkResponse({ type: GameSagaLookupResponseDto })
  async getGameSaga(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<GameSagaLookupResponseDto> {
    parseGameSource(sourceParam);
    return { saga: await this.gameSagaService.getSaga(user.sub, sourceId) };
  }

  /** The page's first paint, from the stored game alone (no IGDB call). */
  @Get(":source/:sourceId/stored")
  @ApiOkResponse({ type: StoredGameDetailResponseDto })
  async getStoredGameDetail(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<StoredGameDetailResponseDto> {
    return {
      detail: await this.gameLibraryService.getStoredGameDetail(
        user.sub,
        parseGameSource(sourceParam),
        sourceId,
      ),
    };
  }

  /** Game detail page: catalogue metadata + the user's library state. */
  @Get(":source/:sourceId")
  @ApiOkResponse({ type: GameDetailResponseDto })
  getGameDetail(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<GameDetailResponseDto> {
    return this.gameLibraryService.getGameDetail(
      user.sub,
      parseGameSource(sourceParam),
      sourceId,
    );
  }
}

function parseGameSource(value: string): GameSource {
  return parseEnumParam(value, [GameSource.IGDB], "game source");
}
