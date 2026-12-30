import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { JobsModule } from "../jobs/jobs.module";
import { ListsModule } from "../lists/lists.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { UserGatesModule } from "../users/user-gates.module";
import { PodcastCoverController } from "./podcast-cover.controller";
import { PodcastCoverService } from "./podcast-cover.service";
import { PodcastEpisodesService } from "./podcast-episodes.service";
import { PodcastItemService } from "./podcast-item.service";
import { PodcastLibraryService } from "./podcast-library.service";
import { PodcastProgressService } from "./podcast-progress.service";
import { PodcastsDomainAdapter } from "./podcasts-domain.adapter";
import { PodcastsController } from "./podcasts.controller";
import { PodcastIndexProvider } from "./providers/podcast-index.provider";

@Module({
  imports: [
    UserGatesModule,
    ReviewsModule,
    ListsModule,
    EventsModule,
    JobsModule,
  ],
  controllers: [PodcastsController, PodcastCoverController],
  providers: [
    PodcastsDomainAdapter,
    PodcastCoverService,
    PodcastItemService,
    PodcastLibraryService,
    PodcastEpisodesService,
    PodcastProgressService,
    PodcastIndexProvider,
  ],
  exports: [
    PodcastsDomainAdapter,
    PodcastItemService,
    PodcastLibraryService,
    PodcastIndexProvider,
  ],
})
export class PodcastsModule {}
