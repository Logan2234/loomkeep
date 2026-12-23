import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { GamificationModule } from "../gamification/gamification.module";
import { JobsModule } from "../jobs/jobs.module";
import { ListsModule } from "../lists/lists.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { UserGatesModule } from "../users/user-gates.module";
import { BookItemService } from "./book-item.service";
import { BookLibraryService } from "./book-library.service";
import { BookMilestonesService } from "./book-milestones.service";
import { BookReadingService } from "./book-reading.service";
import { BookSagaService } from "./book-saga.service";
import { BookSessionService } from "./book-session.service";
import { BooksDomainAdapter } from "./books-domain.adapter";
import { BooksController } from "./books.controller";
import { OpenLibraryProvider } from "./providers/open-library.provider";
import { ReadingGoalService } from "./reading-goal.service";

// Import flows live in the generic ImportModule (its book sources reuse
// BookItemService, hence the export).
@Module({
  imports: [
    UserGatesModule,
    ReviewsModule,
    GamificationModule,
    ListsModule,
    EventsModule,
    JobsModule,
  ],
  controllers: [BooksController],
  providers: [
    BooksDomainAdapter,
    BookItemService,
    BookLibraryService,
    BookMilestonesService,
    BookReadingService,
    ReadingGoalService,
    BookSagaService,
    BookSessionService,
    OpenLibraryProvider,
  ],
  exports: [
    BooksDomainAdapter,
    BookItemService,
    BookLibraryService,
    BookSessionService,
    BookSagaService,
    ReadingGoalService,
    OpenLibraryProvider,
  ],
})
export class BooksModule {}
