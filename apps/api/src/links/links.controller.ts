import { ErrorCode } from "@loomkeep/shared/catalog";
import { Controller, Get, HttpStatus, Query } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOkResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Public } from "../auth/decorators/public.decorator";
import { AppException } from "../common/app.exception";
import { ResolveLinkResultResponseDto } from "./dto/resolve-link-response.dto";
import { WorkPreviewResponseDto } from "./dto/work-preview-response.dto";
import { LinkResolverService } from "./link-resolver.service";
import type { ResolveLinkResultDto } from "./link.types";
import { WorkPreviewService } from "./work-preview.service";

@Controller("links")
export class LinksController {
  constructor(
    private readonly resolver: LinkResolverService,
    private readonly previews: WorkPreviewService,
    private readonly config: ConfigService,
  ) {}

  /** The Loomkeep page behind a TMDB/IMDb/Steam/… link, for the share target. */
  @Get("resolve")
  @ApiOkResponse({ type: ResolveLinkResultResponseDto })
  async resolve(@Query("url") url = ""): Promise<ResolveLinkResultDto> {
    return { match: await this.resolver.resolve(url) };
  }

  /**
   * A work page's title, synopsis and image, for the card a shared link
   * draws. Only on an instance open to search engines: elsewhere it would
   * tell a stranger what the cache holds. The web server asks on behalf of
   * every visitor, from its one address, hence the higher limit.
   */
  @Public()
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @Get("preview")
  @ApiOkResponse({ type: WorkPreviewResponseDto })
  async preview(@Query("path") path = ""): Promise<WorkPreviewResponseDto> {
    const preview =
      this.config.get("PUBLIC_SEARCH_INDEXING") === "true"
        ? await this.previews.find(path)
        : null;

    if (!preview) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogItemNotFound,
      );
    }

    return preview;
  }
}
