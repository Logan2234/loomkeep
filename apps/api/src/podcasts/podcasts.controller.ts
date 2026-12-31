import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  PODCAST_BACKLOG_FILTERS,
  type PagedResult,
} from "@loomkeep/shared/contracts";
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
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import { parseEnumParam } from "../common/parse-enum-param.util";
import { DomainGated } from "../users/domain-gate.guard";
import {
  BulkEntriesResultResponseDto,
  BulkEntriesTargetBody,
} from "../work/dto/bulk-entries.dto";
import { EntryStatusCountResponseDto } from "../work/dto/entry-status-count.dto";
import { parseListEntriesQuery } from "../work/entry-lifecycle.util";
import { BulkUpdatePodcastEntriesBody } from "./dto/bulk-update-podcast-entries.dto";
import {
  EpisodeListensBatchDto,
  EpisodeListensResponseDto,
  UndoEpisodeListensDto,
} from "./dto/episode-listens.dto";
import { PodcastBacklogResponseDto } from "./dto/podcast-backlog-response.dto";
import { PodcastDetailResponseDto } from "./dto/podcast-detail-response.dto";
import {
  PodcastBacklogQueryDto,
  PodcastEntriesQueryDto,
  PodcastStatusCountsQueryDto,
} from "./dto/podcast-entries-query.dto";
import {
  PodcastEntryResponseDto,
  PodcastEntryUpdateResponseDto,
  PodcastToListenResponseDto,
} from "./dto/podcast-entry-response.dto";
import { PodcastEpisodesResponseDto } from "./dto/podcast-episode-response.dto";
import { PodcastEpisodesQueryDto } from "./dto/podcast-episodes-query.dto";
import { PodcastProgressResponseDto } from "./dto/podcast-progress-response.dto";
import { PodcastSearchResponseDto } from "./dto/podcast-search-response.dto";
import { UpdatePodcastEntryDto } from "./dto/update-podcast-entry.dto";
import { UpsertPodcastEntryDto } from "./dto/upsert-podcast-entry.dto";
import { PodcastEpisodesService } from "./podcast-episodes.service";
import { PodcastItemService } from "./podcast-item.service";
import { PodcastLibraryService } from "./podcast-library.service";
import { PodcastProgressService } from "./podcast-progress.service";

@DomainGated(Domain.PODCASTS)
@Controller("podcasts")
export class PodcastsController {
  constructor(
    private readonly podcastItems: PodcastItemService,
    private readonly library: PodcastLibraryService,
    private readonly episodes: PodcastEpisodesService,
    private readonly progress: PodcastProgressService,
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
    @Query() query: PodcastEntriesQueryDto,
  ): Promise<PagedResult<PodcastEntryResponseDto>> {
    return this.library.listEntries(user.sub, parsePodcastQuery(query));
  }

  /** How many entries each status holds under the list's other filters. */
  @Get("status-counts")
  @ApiOkResponse({ type: EntryStatusCountResponseDto, isArray: true })
  countStatuses(
    @CurrentUser() user: JwtPayload,
    @Query() query: PodcastStatusCountsQueryDto,
  ): Promise<EntryStatusCountResponseDto[]> {
    return this.library.countStatuses(user.sub, parsePodcastQuery(query));
  }

  /** What waits across the shows the list shows under the same filters. */
  @Get("backlog")
  @ApiOkResponse({ type: PodcastBacklogResponseDto })
  getBacklog(
    @CurrentUser() user: JwtPayload,
    @Query() query: PodcastBacklogQueryDto,
  ): Promise<PodcastBacklogResponseDto> {
    return this.library.getBacklog(user.sub, parseListEntriesQuery(query));
  }

  /** The shows with an episode waiting, for the home page. */
  @Get("to-listen")
  @ApiOkResponse({ type: PodcastToListenResponseDto, isArray: true })
  listToListen(
    @CurrentUser() user: JwtPayload,
  ): Promise<PodcastToListenResponseDto[]> {
    return this.library.listToListen(user.sub);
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
  @ApiOkResponse({ type: PodcastEntryUpdateResponseDto })
  updateEntry(
    @CurrentUser() user: JwtPayload,
    @Param("id") entryId: string,
    @Body() dto: UpdatePodcastEntryDto,
  ): Promise<PodcastEntryUpdateResponseDto> {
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

  /** Marks picked episodes of one show, or takes their listens away. */
  @HttpCode(HttpStatus.OK)
  @Post("episodes/listens/batch")
  @ApiOkResponse({ type: EpisodeListensResponseDto })
  batchEpisodeListens(
    @CurrentUser() user: JwtPayload,
    @Body() dto: EpisodeListensBatchDto,
  ): Promise<EpisodeListensResponseDto> {
    return this.episodes.batchListens(user.sub, dto.action, dto.episodeIds);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("episodes/listens/undo")
  async undoEpisodeListens(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UndoEpisodeListensDto,
  ): Promise<void> {
    await this.episodes.undoListens(user.sub, dto);
  }

  /** Marks everything out up to this episode, itself included. */
  @HttpCode(HttpStatus.OK)
  @Post("episodes/:episodeId/listen-through")
  @ApiOkResponse({ type: EpisodeListensResponseDto })
  listenThrough(
    @CurrentUser() user: JwtPayload,
    @Param("episodeId") episodeId: string,
  ): Promise<EpisodeListensResponseDto> {
    return this.episodes.listenThrough(user.sub, episodeId);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Put("episodes/:episodeId/favorite")
  async addFavoriteEpisode(
    @CurrentUser() user: JwtPayload,
    @Param("episodeId") episodeId: string,
  ): Promise<void> {
    await this.episodes.setFavorite(user.sub, episodeId, true);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete("episodes/:episodeId/favorite")
  async removeFavoriteEpisode(
    @CurrentUser() user: JwtPayload,
    @Param("episodeId") episodeId: string,
  ): Promise<void> {
    await this.episodes.setFavorite(user.sub, episodeId, false);
  }

  @Get(":source/:sourceId/episodes")
  @ApiOkResponse({ type: PodcastEpisodesResponseDto })
  listEpisodes(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
    @Query() query: PodcastEpisodesQueryDto,
  ): Promise<PodcastEpisodesResponseDto> {
    return this.episodes.listEpisodes(
      user.sub,
      parsePodcastSource(sourceParam),
      sourceId,
      {
        page: parsePageQuery(query.page, query.limit, DEFAULT_PAGE_SIZE),
        order: query.order ?? "desc",
        unheard: query.unheard === "true",
        favorite: query.favorite === "true",
      },
    );
  }

  /** Where the user stands in the show: its wave, what to hear next, totals. */
  @Get(":source/:sourceId/progress")
  @ApiOkResponse({ type: PodcastProgressResponseDto })
  getProgress(
    @CurrentUser() user: JwtPayload,
    @Param("source") sourceParam: string,
    @Param("sourceId") sourceId: string,
  ): Promise<PodcastProgressResponseDto> {
    return this.progress.getProgress(
      user.sub,
      parsePodcastSource(sourceParam),
      sourceId,
    );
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
      parsePodcastSource(sourceParam),
      sourceId,
    );
  }
}

const parsePodcastQuery = (query: PodcastEntriesQueryDto) => ({
  ...parseListEntriesQuery(query),
  backlog: PODCAST_BACKLOG_FILTERS.find((filter) => filter === query.backlog),
});

const parsePodcastSource = (value: string): PodcastSource =>
  parseEnumParam(value, [PodcastSource.PODCAST_INDEX], "podcast source");
