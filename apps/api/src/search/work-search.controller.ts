import { Controller, Get, Query } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  CurrentUser,
  type JwtPayload,
} from "../auth/decorators/current-user.decorator";
import { safeLang } from "../common/locale.util";
import { WORK_SEARCH_THROTTLE } from "../common/throttle.constants";
import { CreatorSearchService } from "./creator-search.service";
import { CreatorSearchQueryDto } from "./dto/creator-search-query.dto";
import { CreatorSearchResultResponseDto } from "./dto/creator-search-response.dto";
import { WorkSearchQueryDto } from "./dto/work-search-query.dto";
import {
  WorkSearchHitResponseDto,
  WorkSearchResultResponseDto,
} from "./dto/work-search-response.dto";
import { WorkSearchService } from "./work-search.service";

@Controller("search")
export class WorkSearchController {
  constructor(
    private readonly works: WorkSearchService,
    private readonly creators: CreatorSearchService,
  ) {}

  /** Works across every enabled domain, best match first. */
  @Get("works")
  @Throttle(WORK_SEARCH_THROTTLE)
  @ApiOkResponse({ type: WorkSearchResultResponseDto })
  search(
    @CurrentUser() user: JwtPayload,
    @Query() query: WorkSearchQueryDto,
  ): Promise<WorkSearchResultResponseDto> {
    return this.works.search(user.sub, query.q, {
      catalogs: query.scope !== "local",
      lang: safeLang(query.lang),
    });
  }

  /** The member's latest additions to their library, latest first. */
  @Get("works/recent")
  @ApiOkResponse({ type: WorkSearchHitResponseDto, isArray: true })
  recent(@CurrentUser() user: JwtPayload): Promise<WorkSearchHitResponseDto[]> {
    return this.works.recent(user.sub);
  }

  /** People, studios and franchises whose name matches, strong matches first. */
  @Get("creators")
  @Throttle(WORK_SEARCH_THROTTLE)
  @ApiOkResponse({ type: CreatorSearchResultResponseDto })
  searchCreators(
    @CurrentUser() user: JwtPayload,
    @Query() query: CreatorSearchQueryDto,
  ): Promise<CreatorSearchResultResponseDto> {
    return this.creators.search(user.sub, query.q, {
      scope: query.scope ?? "all",
      lang: safeLang(query.lang),
    });
  }
}
