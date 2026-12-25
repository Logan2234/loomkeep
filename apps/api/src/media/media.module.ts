import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { GamificationModule } from "../gamification/gamification.module";
import { JobsModule } from "../jobs/jobs.module";
import { ListsModule } from "../lists/lists.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { UserGatesModule } from "../users/user-gates.module";
import { MediaBrowseService } from "./media-browse.service";
import { MediaCatalogController } from "./media-catalog.controller";
import { MediaDetailService } from "./media-detail.service";
import { MediaDiscoverService } from "./media-discover.service";
import { MediaDomainAdapter } from "./media-domain.adapter";
import { MediaEpisodesService } from "./media-episodes.service";
import { MediaItemService } from "./media-item.service";
import { MediaLibraryController } from "./media-library.controller";
import { MediaLibraryService } from "./media-library.service";
import { MediaProgressService } from "./media-progress.service";
import { MediaSagaService } from "./media-saga.service";
import { MediaTranslationService } from "./media-translation.service";
import { MediaWatchBatchService } from "./media-watch-batch.service";
import { MediaController } from "./media.controller";
import { OmdbService } from "./omdb.service";
import { TmdbCreatorProvider } from "./providers/tmdb-creator.provider";
import { TmdbProvider } from "./providers/tmdb.provider";
import { SagaSyncService } from "./saga-sync.service";

/**
 * Series, films and anime: their catalogue cache (TMDB, OMDb),
 * what users track of it (entries, episode watches, replays) and their sagas.
 */
@Module({
  imports: [
    UserGatesModule,
    JobsModule,
    ReviewsModule,
    GamificationModule,
    ListsModule,
    EventsModule,
  ],
  controllers: [
    MediaCatalogController,
    MediaLibraryController,
    MediaController,
  ],
  providers: [
    MediaTranslationService,
    MediaBrowseService,
    MediaDomainAdapter,
    MediaItemService,
    TmdbProvider,
    TmdbCreatorProvider,
    OmdbService,
    SagaSyncService,
    MediaProgressService,
    MediaLibraryService,
    MediaEpisodesService,
    MediaWatchBatchService,
    MediaDetailService,
    MediaSagaService,
    MediaDiscoverService,
  ],
  // The providers are exported for import reconciliation (TVDB → TMDB for TV
  // Time, MAL titles → TMDB).
  exports: [
    MediaTranslationService,
    MediaBrowseService,
    MediaDomainAdapter,
    MediaItemService,
    TmdbProvider,
    TmdbCreatorProvider,
    SagaSyncService,
    MediaProgressService,
    MediaLibraryService,
    MediaEpisodesService,
    MediaSagaService,
  ],
})
export class MediaModule {}
