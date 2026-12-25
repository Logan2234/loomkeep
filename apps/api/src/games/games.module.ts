import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { GamificationModule } from "../gamification/gamification.module";
import { JobsModule } from "../jobs/jobs.module";
import { ListsModule } from "../lists/lists.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { UserGatesModule } from "../users/user-gates.module";
import { GameBrowseService } from "./game-browse.service";
import { GameDetailService } from "./game-detail.service";
import { GameEntryAddonService } from "./game-entry-addon.service";
import { GameItemService } from "./game-item.service";
import { GameLibraryService } from "./game-library.service";
import { GameSagaService } from "./game-saga.service";
import { GameSessionService } from "./game-session.service";
import { GamesDomainAdapter } from "./games-domain.adapter";
import { GamesController } from "./games.controller";
import { PlaythroughService } from "./playthrough.service";
import { IgdbProvider } from "./providers/igdb.provider";

// Import flows live in the generic ImportModule (its Steam source reuses
// GameItemService + IgdbProvider, hence the exports).
@Module({
  imports: [
    UserGatesModule,
    ReviewsModule,
    GamificationModule,
    ListsModule,
    EventsModule,
    JobsModule,
  ],
  controllers: [GamesController],
  providers: [
    GameDetailService,
    GameBrowseService,
    GamesDomainAdapter,
    GameEntryAddonService,
    GameItemService,
    GameLibraryService,
    GameSagaService,
    GameSessionService,
    PlaythroughService,
    IgdbProvider,
  ],
  exports: [
    GameBrowseService,
    GamesDomainAdapter,
    GameItemService,
    GameLibraryService,
    GameSessionService,
    GameSagaService,
    IgdbProvider,
  ],
})
export class GamesModule {}
