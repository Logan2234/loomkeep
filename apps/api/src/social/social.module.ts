import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EventsModule } from "../events/events.module";
import { GamificationModule } from "../gamification/gamification.module";
import { JobsModule } from "../jobs/jobs.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ReportsModule } from "../reports/reports.module";
import { UserGatesModule } from "../users/user-gates.module";
import { ActivityReactionService } from "./activity-reaction.service";
import { ActivityRetentionService } from "./activity-retention.service";
import { ActivityService } from "./activity.service";
import { BlockService } from "./block.service";
import { EntryActivityListener } from "./entry-activity.listener";
import { FollowService } from "./follow.service";
import { InvitationFollowListener } from "./invitation-follow.listener";
import { LeaderboardController } from "./leaderboard/leaderboard.controller";
import { LeaderboardService } from "./leaderboard/leaderboard.service";
import { MediaActivityListener } from "./media-activity.listener";
import { MemberService } from "./member.service";
import { PersonalInvitationController } from "./personal-invitation.controller";
import { PrivacyController } from "./privacy.controller";
import { PrivacyService } from "./privacy.service";
import { ProfileService } from "./profile.service";
import { SessionActivityListener } from "./session-activity.listener";
import { SocialController } from "./social.controller";
import { VisibilityService } from "./visibility.service";
import { WorkFriendsService } from "./work-friends.service";

// Social routes are gated behind SOCIAL_ENABLED through SocialFeatureGuard.
// The leaderboard lives here rather than in GamificationModule: it's inherently
// social-gated and leans on FollowService for the friends scope — putting it
// in Gamification would need Gamification to import Social, which already
// imports Gamification (AchievementService), a real circular dependency.
@Module({
  imports: [
    AuthModule,
    NotificationsModule,
    GamificationModule,
    EventsModule,
    UserGatesModule,
    ReportsModule,
    JobsModule,
  ],
  controllers: [
    SocialController,
    PrivacyController,
    LeaderboardController,
    PersonalInvitationController,
  ],
  providers: [
    BlockService,
    VisibilityService,
    FollowService,
    ProfileService,
    PrivacyService,
    ActivityService,
    ActivityRetentionService,
    ActivityReactionService,
    MemberService,
    LeaderboardService,
    WorkFriendsService,
    InvitationFollowListener,
    EntryActivityListener,
    SessionActivityListener,
    MediaActivityListener,
  ],
  exports: [
    BlockService,
    VisibilityService,
    ActivityService,
    ActivityRetentionService,
    FollowService,
    ProfileService,
    WorkFriendsService,
  ],
})
export class SocialModule {}
