import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { JobsModule } from "../jobs/jobs.module";
import { AchievementService } from "./achievements/achievement.service";
import { AchievementsController } from "./achievements/achievements.controller";
import { TotpAchievementListener } from "./achievements/totp-achievement.listener";
import { EntryXpListener } from "./entry-xp.listener";
import { GamificationController } from "./gamification.controller";
import { MediaXpListener } from "./media-xp.listener";
import { MilestoneXpListener } from "./milestone-xp.listener";
import { MusicXpListener } from "./music-xp.listener";
import { OnboardingController } from "./onboarding/onboarding.controller";
import { OnboardingService } from "./onboarding/onboarding.service";
import { PodcastXpListener } from "./podcast-xp.listener";
import { SessionXpListener } from "./session-xp.listener";
import { SessionXpService } from "./session-xp.service";
import { XpHistoryService } from "./xp-history.service";
import { XpService } from "./xp.service";

// G1: XP ledger + level curve. G2 adds the achievement engine (registry in
// achievements/registry.ts) and its /achievements endpoints. GET
// /gamification/me serves the viewer their own XP without going through the
// social profile, so levels keep working on a SOCIAL_ENABLED=false instance
// ("solo first"). The leaderboard is social-gated by nature, so it lives
// in SocialModule instead — see the comment there.
@Module({
  imports: [JobsModule, EventsModule],
  controllers: [
    AchievementsController,
    GamificationController,
    OnboardingController,
  ],
  providers: [
    XpService,
    XpHistoryService,
    SessionXpService,
    AchievementService,
    OnboardingService,
    TotpAchievementListener,
    EntryXpListener,
    MediaXpListener,
    MusicXpListener,
    PodcastXpListener,
    MilestoneXpListener,
    SessionXpListener,
  ],
  exports: [XpService, SessionXpService, AchievementService],
})
export class GamificationModule {}
