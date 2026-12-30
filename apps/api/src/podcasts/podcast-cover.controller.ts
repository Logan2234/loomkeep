import { ErrorCode } from "@loomkeep/shared/catalog";
import { Controller, Get, HttpStatus, Query, Res } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { FastifyReply } from "fastify";
import { Public } from "../auth/decorators/public.decorator";
import { AppException } from "../common/app.exception";
import { PodcastCoverService } from "./podcast-cover.service";
import {
  PODCAST_COVER_PATH,
  readPodcastCoverToken,
} from "./podcast-cover.util";

/**
 * Public, like an avatar: an `<img>`, an email or a home-screen widget loads
 * it without a session. The signed address is what limits it.
 */
@ApiExcludeController()
@Public()
@Controller(PODCAST_COVER_PATH)
export class PodcastCoverController {
  constructor(private readonly covers: PodcastCoverService) {}

  // A library page alone shows dozens of them.
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @Get()
  async getCover(
    @Res() reply: FastifyReply,
    @Query("t") token?: string,
  ): Promise<void> {
    const feedUrl =
      typeof token === "string" ? readPodcastCoverToken(token) : null;
    const cover = feedUrl && (await this.covers.getCover(feedUrl));

    if (!cover) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CatalogItemNotFound,
      );
    }

    void reply
      .header("Cache-Control", "public, max-age=2592000, immutable")
      // For a web app on another origin than the API, and for the page to read
      // the cover's colours (see UsersController.getAvatar).
      .header("Cross-Origin-Resource-Policy", "cross-origin")
      .header("Access-Control-Allow-Origin", "*")
      .type("image/jpeg")
      .send(cover);
  }
}
