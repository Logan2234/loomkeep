import { ErrorCode } from "@loomkeep/shared/catalog";
import type { PagedResult } from "@loomkeep/shared/contracts";
import { Domain, MusicSource } from "@loomkeep/shared/enums";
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
import { ApiOkResponse } from "@nestjs/swagger";
import type { JwtPayload } from "../auth/decorators/current-user.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { AppException } from "../common/app.exception";
import { PagedResponseDto } from "../common/dto/paged-response.dto";
import { safeLang } from "../common/locale.util";
import { parseEnumParam } from "../common/parse-enum-param.util";
import { toQueryArray } from "../common/query-array.util";
import { PileSummaryResponseDto } from "../stats/dto/pile-summary-response.dto";
import { DomainGated } from "../users/domain-gate.guard";
import {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import { parseListEntriesQuery } from "../work/entry-lifecycle.util";
import { AddAlbumRelistenDto } from "./dto/add-album-relisten.dto";
import { AddFavoriteTrackDto } from "./dto/add-favorite-track.dto";
import { BulkUpdateMusicEntriesBody } from "./dto/bulk-update-music-entries.dto";
import { MusicBarcodeResponseDto } from "./dto/music-barcode-response.dto";
import {
  MusicDetailResponseDto,
  MusicExtrasResponseDto,
  StoredMusicDetailResponseDto,
} from "./dto/music-detail-response.dto";
import {
  LibraryArtistsResponseDto,
  MusicDiscographyResponseDto,
} from "./dto/music-discography-response.dto";
import { MusicEntryResponseDto } from "./dto/music-entry-response.dto";
import { MusicSearchResponseDto } from "./dto/music-search-response.dto";
import { MusicTrackCreditsResponseDto } from "./dto/music-track-credits-response.dto";
import { MusicWikipediaResponseDto } from "./dto/music-wikipedia-response.dto";
import { UpdateMusicEntryDto } from "./dto/update-music-entry.dto";
import { UpsertMusicEntryDto } from "./dto/upsert-music-entry.dto";
import { MusicDiscographyService } from "./music-discography.service";
import { MusicItemService } from "./music-item.service";
import { MusicLibraryService } from "./music-library.service";

@DomainGated(Domain.MUSIC)
@Controller("music")
export class MusicController {
  constructor(
    private readonly musicItemService: MusicItemService,
    private readonly musicLibraryService: MusicLibraryService,
    private readonly discography: MusicDiscographyService,
  ) {}

  /** The album a scanned disc's barcode belongs to, with the disc's format (MUS-70). */
  @Get("barcode/:code")
  @ApiOkResponse({ type: MusicBarcodeResponseDto })
  findByBarcode(@Param("code") code: string): Promise<MusicBarcodeResponseDto> {
    return this.musicItemService.findByBarcode(code);
  }

  /** The library's Artists view (MUS-32): every artist its albums credit, with their progress. */
  @Get("artists")
  @ApiOkResponse({ type: LibraryArtistsResponseDto })
  getLibraryArtists(
    @CurrentUser() user: JwtPayload,
  ): Promise<LibraryArtistsResponseDto> {
    return this.discography.getLibraryArtists(user.sub);
  }

  /** Live catalogue search (MusicBrainz). */
  @Get("search")
  @ApiOkResponse({ type: MusicSearchResponseDto })
  async search(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
  ): Promise<MusicSearchResponseDto> {
    const query = q?.trim();

    if (!query) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.CatalogSearchQueryRequired,
      );
    }

    const results = await this.musicItemService.search(query);
    return { results };
  }

  @Get()
  @ApiOkResponse({ type: PagedResponseDto(MusicEntryResponseDto) })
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
    @Query("loan") loan?: string,
    @Query("type") type?: string | string[],
  ): Promise<PagedResult<MusicEntryResponseDto>> {
    return this.musicLibraryService.listEntries(user.sub, {
      albumTypes: toQueryArray(type),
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

  /** What's left in the pile among the entries the list shows under the same filters. */
  @Get("pile")
  @ApiOkResponse({ type: PileSummaryResponseDto })
  async getPile(
    @CurrentUser() user: JwtPayload,
    @Query("q") q?: string,
    @Query("favorite") favorite?: string,
    @Query("status") status?: string | string[],
    @Query("lang") lang?: string,
    @Query("loan") loan?: string,
    @Query("type") type?: string | string[],
  ): Promise<PileSummaryResponseDto> {
    return this.musicLibraryService.getPile(user.sub, {
      albumTypes: toQueryArray(type),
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
    @Query("loan") loan?: string,
    @Query("type") type?: string | string[],
  ): Promise<EntryStatusCountResponseDto[]> {
    return this.musicLibraryService.countStatuses(user.sub, {
      albumTypes: toQueryArray(type),
      ...parseListEntriesQuery({ q, favorite, lang, loan }),
    });
  }

  @Put()
  @ApiOkResponse({ type: MusicEntryResponseDto })
  async upsertEntry(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpsertMusicEntryDto,
  ): Promise<MusicEntryResponseDto> {
    return this.musicLibraryService.upsertEntry(user.sub, dto);
  }

  @Get("entries/:id")
  @ApiOkResponse({ type: MusicEntryResponseDto })
  async getEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<MusicEntryResponseDto> {
    return this.musicLibraryService.getEntry(user.sub, entryId);
  }

  @Patch("entries/:id")
  @ApiOkResponse({ type: MusicEntryResponseDto })
  async updateEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Body() dto: UpdateMusicEntryDto,
  ): Promise<MusicEntryResponseDto> {
    return this.musicLibraryService.updateEntry(user.sub, entryId, dto);
  }

  /** One change applied to many entries (UX-04), with a single update's side effects on each. */
  @HttpCode(HttpStatus.OK)
  @Post("entries/bulk")
  @ApiOkResponse({ type: BulkEntriesResultResponseDto })
  async bulkUpdate(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkUpdateMusicEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return this.musicLibraryService.bulkUpdate(user.sub, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post("entries/bulk-delete")
  @ApiOkResponse({ type: BulkEntriesResultResponseDto })
  async bulkDelete(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return this.musicLibraryService.bulkDelete(user.sub, dto);
  }

  /** Logs a listen of an album beyond its first one. */
  @Post("entries/:id/relistens")
  @ApiOkResponse({ type: MusicEntryResponseDto })
  addRelisten(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Body() dto: AddAlbumRelistenDto,
  ): Promise<MusicEntryResponseDto> {
    return this.musicLibraryService.addRelisten(user.sub, entryId, dto);
  }

  /** Stars a track of an album in the library (private). */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put("entries/:id/favorite-tracks/:recordingId")
  async addFavoriteTrack(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Param("recordingId") recordingId: string,
    @Body() dto: AddFavoriteTrackDto,
  ): Promise<void> {
    await this.musicLibraryService.addFavoriteTrack(
      user.sub,
      entryId,
      recordingId,
      dto,
    );
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("entries/:id/favorite-tracks/:recordingId")
  async removeFavoriteTrack(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Param("recordingId") recordingId: string,
  ): Promise<void> {
    await this.musicLibraryService.removeFavoriteTrack(
      user.sub,
      entryId,
      recordingId,
    );
  }

  /** Takes back the first listen (the oldest relisten takes its place). */
  @Delete("entries/:id/first-listen")
  @ApiOkResponse({ type: MusicEntryResponseDto })
  removeFirstListen(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<MusicEntryResponseDto> {
    return this.musicLibraryService.removeFirstListen(user.sub, entryId);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("relistens/:id")
  async deleteRelisten(
    @CurrentUser() user: JwtPayload,
    @Param("id") relistenId: string,
  ): Promise<void> {
    await this.musicLibraryService.deleteRelisten(user.sub, relistenId);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("entries/:id")
  async deleteEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<void> {
    await this.musicLibraryService.deleteEntry(user.sub, entryId);
  }

  /** The page's first paint, from the stored album alone (no MusicBrainz call). */
  @Get(":source/:sourceId/stored")
  @ApiOkResponse({ type: StoredMusicDetailResponseDto })
  async getStoredMusicDetail(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<StoredMusicDetailResponseDto> {
    return {
      detail: await this.musicLibraryService.getStoredMusicDetail(
        user.sub,
        parseMusicSource(sourceParam),
        sourceId,
      ),
    };
  }

  /** Below the fold of an album page: archived covers. */
  @Get(":source/:sourceId/extras")
  @ApiOkResponse({ type: MusicExtrasResponseDto })
  getMusicExtras(
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<MusicExtrasResponseDto> {
    return this.musicItemService.getExtras(
      parseMusicSource(sourceParam),
      sourceId,
    );
  }

  /** Each track's credits (MUS-41), asked once the page is on screen. */
  @Get(":source/:sourceId/track-credits")
  @ApiOkResponse({ type: MusicTrackCreditsResponseDto })
  async getMusicTrackCredits(
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<MusicTrackCreditsResponseDto> {
    return {
      tracks: await this.musicItemService.getTrackCredits(
        parseMusicSource(sourceParam),
        sourceId,
      ),
    };
  }

  /** An album page's discography card: its artist's studio albums, with the viewer's statuses. */
  @Get(":source/:sourceId/discography")
  @ApiOkResponse({ type: MusicDiscographyResponseDto })
  getMusicDiscography(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<MusicDiscographyResponseDto> {
    return this.discography.getDiscography(
      user.sub,
      parseMusicSource(sourceParam),
      sourceId,
    );
  }

  /** The album's Wikipedia introduction, in the reader's language if any. */
  @Get(":source/:sourceId/wikipedia")
  @ApiOkResponse({ type: MusicWikipediaResponseDto })
  async getMusicWikipedia(
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
    @Query("lang") lang?: string,
  ): Promise<MusicWikipediaResponseDto> {
    return {
      summary: await this.musicItemService.getWikipediaSummary(
        parseMusicSource(sourceParam),
        sourceId,
        safeLang(lang) ?? "en",
      ),
    };
  }

  /** Album detail page: catalogue metadata + the user's library state. */
  @Get(":source/:sourceId")
  @ApiOkResponse({ type: MusicDetailResponseDto })
  async getMusicDetail(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<MusicDetailResponseDto> {
    return this.musicLibraryService.getMusicDetail(
      user.sub,
      parseMusicSource(sourceParam),
      sourceId,
    );
  }
}

function parseMusicSource(value: string): MusicSource {
  return parseEnumParam(value, [MusicSource.MUSICBRAINZ], "music source");
}
