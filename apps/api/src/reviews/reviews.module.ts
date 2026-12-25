import { Module } from "@nestjs/common";
import { GamificationModule } from "../gamification/gamification.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ReportsModule } from "../reports/reports.module";
import { SocialModule } from "../social/social.module";
import { UserGatesModule } from "../users/user-gates.module";
import { RatingService } from "./rating.service";
import { ReviewPublisherService } from "./review-publisher.service";
import { ReviewVoteService } from "./review-vote.service";
import { ReviewController } from "./review.controller";
import { ReviewService } from "./review.service";

// P4 reviews. Owning-a-review CRUD is always available (rating works offline);
// reading others' reviews is gated by SocialFeatureGuard on the controller.
// Imports SocialModule for the shared VisibilityService, and re-exports it so
// the domain modules (which already import ReviewsModule) can inject the shared
// ActivityService for feed emission. ReportsModule backs the "report this
// review" endpoint.
@Module({
  imports: [
    SocialModule,
    UserGatesModule,
    GamificationModule,
    ReportsModule,
    NotificationsModule,
  ],
  controllers: [ReviewController],
  providers: [
    ReviewPublisherService,
    RatingService,
    ReviewService,
    ReviewVoteService,
  ],
  exports: [RatingService, ReviewService, SocialModule],
})
export class ReviewsModule {}
