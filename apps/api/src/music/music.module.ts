import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { JobsModule } from "../jobs/jobs.module";
import { ListsModule } from "../lists/lists.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { UserGatesModule } from "../users/user-gates.module";
import { MusicArtistService } from "./music-artist.service";
import { MusicBrowseService } from "./music-browse.service";
import { MusicDetailService } from "./music-detail.service";
import { MusicDiscographyService } from "./music-discography.service";
import { MusicDomainAdapter } from "./music-domain.adapter";
import { MusicItemService } from "./music-item.service";
import { MusicLibraryService } from "./music-library.service";
import { MusicController } from "./music.controller";
import { ListenBrainzProvider } from "./providers/listenbrainz.provider";
import { LocalMusicBrainzCatalog } from "./providers/local-musicbrainz.catalog";
import { MusicBrainzProvider } from "./providers/musicbrainz.provider";
import { WikipediaProvider } from "./providers/wikipedia.provider";
import { RelistenService } from "./relisten.service";

@Module({
  imports: [
    UserGatesModule,
    ReviewsModule,
    ListsModule,
    EventsModule,
    JobsModule,
  ],
  controllers: [MusicController],
  providers: [
    MusicDetailService,
    MusicBrowseService,
    MusicDomainAdapter,
    MusicItemService,
    MusicLibraryService,
    RelistenService,
    MusicArtistService,
    MusicDiscographyService,
    MusicBrainzProvider,
    ListenBrainzProvider,
    LocalMusicBrainzCatalog,
    WikipediaProvider,
  ],
  exports: [
    MusicBrowseService,
    MusicDomainAdapter,
    MusicItemService,
    MusicLibraryService,
    MusicArtistService,
    MusicBrainzProvider,
    ListenBrainzProvider,
  ],
})
export class MusicModule {}
