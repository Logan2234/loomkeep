import { ErrorCode } from "@loomkeep/shared/catalog";
import type { PagedResult } from "@loomkeep/shared/contracts";
import { Domain, PodcastSource } from "@loomkeep/shared/enums";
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
import { parseEnumParam } from "../common/parse-enum-param.util";
import { DomainGated } from "../users/domain-gate.guard";
import {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import { ListEntriesQueryDto } from "../work/dto/list-entries-query.dto";
import { parseListEntriesQuery } from "../work/entry-lifecycle.util";
import { BulkUpdatePodcastEntriesBody } from "./dto/bulk-update-podcast-entries.dto";
import { PodcastDetailResponseDto } from "./dto/podcast-detail-response.dto";
import { PodcastStatusCountsQueryDto } from "./dto/podcast-entries-query.dto";
import { PodcastEntryResponseDto } from "./dto/podcast-entry-response.dto";
import { PodcastSearchResponseDto } from "./dto/podcast-search-response.dto";
import { UpdatePodcastEntryDto } from "./dto/update-podcast-entry.dto";
import { UpsertPodcastEntryDto } from "./dto/upsert-podcast-entry.dto";
import { PodcastItemService } from "./podcast-item.service";
import { PodcastLibraryService } from "./podcast-library.service";

@DomainGated(Domain.PODCASTS)
@Controller("podcasts")
export class PodcastsController {
  constructor(
    private readonly podcastItems: PodcastItemService,
    private readonly library: PodcastLibraryService,
  ) {}

  /** Live catalogue search (Podcast Index). */
  @Get("search")
  @ApiOkResponse({ type: PodcastSearchResponseDto })
  async search(@Query("q") q?: string): Promise<PodcastSearchResponseDto> {
    const query = q?.trim();

    if (!query) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.CatalogSearchQueryRequired,
      );
    }

    return { results: await this.podcastItems.search(query) };
  }

  @Get()
  @ApiOkResponse({ type: PagedResponseDto(PodcastEntryResponseDto) })
  listEntries(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListEntriesQueryDto,
  ): Promise<PagedResult<PodcastEntryResponseDto>> {
    return this.library.listEntries(user.sub, parseListEntriesQuery(query));
  }

  /** How many entries each status holds under the list's other filters. */
  @Get("status-counts")
  @ApiOkResponse({ type: EntryStatusCountResponseDto, isArray: true })
  countStatuses(
    @CurrentUser() user: JwtPayload,
    @Query() query: PodcastStatusCountsQueryDto,
  ): Promise<EntryStatusCountResponseDto[]> {
    return this.library.countStatuses(user.sub, parseListEntriesQuery(query));
  }

  @Put()
  @ApiOkResponse({ type: PodcastEntryResponseDto })
  upsertEntry(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpsertPodcastEntryDto,
  ): Promise<PodcastEntryResponseDto> {
    return this.library.upsertEntry(user.sub, dto);
  }

  @Get("entries/:id")
  @ApiOkResponse({ type: PodcastEntryResponseDto })
  getEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<PodcastEntryResponseDto> {
    return this.library.getEntry(user.sub, entryId);
  }

  @Patch("entries/:id")
  @ApiOkResponse({ type: PodcastEntryResponseDto })
  updateEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Body() dto: UpdatePodcastEntryDto,
  ): Promise<PodcastEntryResponseDto> {
    return this.library.updateEntry(user.sub, entryId, dto);
  }

  /** One change applied to many entries, with a single update's side effects on each. */
  @HttpCode(HttpStatus.OK)
  @Post("entries/bulk")
  @ApiOkResponse({ type: BulkEntriesResultResponseDto })
  bulkUpdate(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkUpdatePodcastEntriesBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return this.library.bulkUpdate(user.sub, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post("entries/bulk-delete")
  @ApiOkResponse({ type: BulkEntriesResultResponseDto })
  bulkDelete(
    @CurrentUser() user: JwtPayload,
    @Body() dto: BulkEntriesTargetBody,
  ): Promise<BulkEntriesResultResponseDto> {
    return this.library.bulkDelete(user.sub, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("entries/:id")
  async deleteEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
  ): Promise<void> {
    await this.library.deleteEntry(user.sub, entryId);
  }

  /** The show's page: catalogue metadata + the user's library state. */
  @Get(":source/:sourceId")
  @ApiOkResponse({ type: PodcastDetailResponseDto })
  getPodcastDetail(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<PodcastDetailResponseDto> {
    return this.library.getPodcastDetail(
      user.sub,
      parseEnumParam(
        sourceParam,
        [PodcastSource.PODCAST_INDEX],
        "podcast source",
      ),
      sourceId,
    );
  }
}
