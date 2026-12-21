import { Module } from "@nestjs/common";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { LibraryModule } from "../library/library.module";
import { MediaModule } from "../media/media.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { SocialModule } from "../social/social.module";
import { StatsModule } from "../stats/stats.module";
import { UserGatesModule } from "../users/user-gates.module";
import { ArrFeedController } from "./arr/arr-feed.controller";
import { ArrFeedService } from "./arr/arr-feed.service";
import { CalendarFeedController } from "./calendar/calendar-feed.controller";
import { CalendarFeedService } from "./calendar/calendar-feed.service";
import { EeLicenseGuard } from "./licensing/ee-license.guard";
import { EeStatusController } from "./licensing/ee-status.controller";
import { LicenseService } from "./licensing/license.service";
import { ActivityFeedController } from "./social/activity-feed.controller";
import { ActivityFeedService } from "./social/activity-feed.service";
import { AdvancedStatsService } from "./stats/advanced-stats.service";
import { SubscriptionsController } from "./subscriptions/subscriptions.controller";
import { SubscriptionsService } from "./subscriptions/subscriptions.service";

/**
 * Everything under `ee/` is licensed under LICENSE-EE, not the AGPL. The
 * core never imports from here; app.module.ts is the one place that does.
 */
@Module({
  imports: [
    MediaModule,
    EntitlementsModule,
    LibraryModule,
    ReviewsModule,
    StatsModule,
    SocialModule,
    UserGatesModule,
  ],
  controllers: [
    EeStatusController,
    CalendarFeedController,
    ArrFeedController,
    ActivityFeedController,
    SubscriptionsController,
  ],
  providers: [
    LicenseService,
    EeLicenseGuard,
    CalendarFeedService,
    ArrFeedService,
    AdvancedStatsService,
    ActivityFeedService,
    SubscriptionsService,
  ],
})
export class EeModule {}
