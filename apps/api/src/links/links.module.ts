import { Module } from "@nestjs/common";
import { BooksModule } from "../books/books.module";
import { GamesModule } from "../games/games.module";
import { MediaModule } from "../media/media.module";
import { MusicModule } from "../music/music.module";
import { PodcastsModule } from "../podcasts/podcasts.module";
import { LinkResolverService } from "./link-resolver.service";
import { LinksController } from "./links.controller";
import { WorkPageService } from "./work-page.service";
import { WorkPreviewService } from "./work-preview.service";

@Module({
  imports: [MediaModule, GamesModule, BooksModule, MusicModule, PodcastsModule],
  controllers: [LinksController],
  providers: [LinkResolverService, WorkPageService, WorkPreviewService],
  exports: [LinkResolverService, WorkPageService],
})
export class LinksModule {}
