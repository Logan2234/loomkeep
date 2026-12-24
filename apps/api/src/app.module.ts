import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { ScheduleModule } from "@nestjs/schedule";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { AdminModule } from "./admin/admin.module";
import { ApiKeyAuthModule } from "./api-keys/api-key-auth.module";
import { ApiKeysModule } from "./api-keys/api-keys.module";
import { AuthModule } from "./auth/auth.module";
import { JwtAuthGuard } from "./auth/guards/jwt-auth.guard";
import { SessionCacheModule } from "./auth/session-cache.module";
import { BooksModule } from "./books/books.module";
import { ChatApiModule } from "./chat/chat-api.module";
import { CommentsModule } from "./comments/comments.module";
import { AllExceptionsFilter } from "./common/all-exceptions.filter";
import { CommonModule } from "./common/common.module";
import { loggerOptions } from "./common/logger.config";
import { RequestOriginGuard } from "./common/request-origin.guard";
import { RuntimeConfigModule } from "./config/config.module";
import { validateEnv } from "./config/env.validation";
import { ContactModule } from "./contact/contact.module";
import { CreatorsModule } from "./creators/creators.module";
import { EeModule } from "./ee/ee.module";
import { EventsModule } from "./events/events.module";
import { FeatureFlagsModule } from "./feature-flags/feature-flags.module";
import { GamesModule } from "./games/games.module";
import { GamificationModule } from "./gamification/gamification.module";
import { HealthModule } from "./health/health.module";
import { HomeScreenWidgetsModule } from "./home-screen-widgets/home-screen-widgets.module";
import { ImportModule } from "./import/import.module";
import { InstanceSettingsModule } from "./instance-settings/instance-settings.module";
import { LibraryModule } from "./library/library.module";
import { LinksModule } from "./links/links.module";
import { ListWorksModule } from "./lists/list-works.module";
import { ListsModule } from "./lists/lists.module";
import { MailModule } from "./mail/mail.module";
import { MediaModule } from "./media/media.module";
import { MetricsModule } from "./metrics/metrics.module";
import { MusicModule } from "./music/music.module";
import { AdultImageKeysService } from "./native-app/adult-image-keys.service";
import { NativeAppAdultImagesInterceptor } from "./native-app/native-app-adult-images.interceptor";
import { NewsletterModule } from "./newsletter/newsletter.module";
import { NotificationActionsModule } from "./notification-actions/notification-actions.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { PodcastsModule } from "./podcasts/podcasts.module";
import { PrismaModule } from "./prisma/prisma.module";
import { PublicApiModule } from "./public-api/public-api.module";
import { QuotaModule } from "./quota/quota.module";
import { ReviewsModule } from "./reviews/reviews.module";
import { SavedViewsModule } from "./saved-views/saved-views.module";
import { SearchModule } from "./search/search.module";
import { SessionTimerModule } from "./session-timer/session-timer.module";
import { ShowcaseModule } from "./showcase/showcase.module";
import { SocialModule } from "./social/social.module";
import { StarterModule } from "./starter/starter.module";
import { StatsModule } from "./stats/stats.module";
import { UsersModule } from "./users/users.module";

@Module({
  imports: [
    // apps/api/.env only needs to hold the values that must differ from the
    // Docker deployment (NODE_ENV, DATABASE_URL, WEB_ORIGIN); everything
    // else (provider API keys, JWT secrets, SMTP, LOG_LEVEL...) is read from
    // the repo-root .env, the same file docker-compose.yml interpolates from.
    // First match wins, so apps/api/.env can still override a root value.
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "../../.env"],
      validate: validateEnv,
    }),
    LoggerModule.forRoot(loggerOptions),
    ScheduleModule.forRoot(),
    // Default: 60 req/min per IP for the whole API. Sensitive auth routes
    // (login, register, forgot/reset password) apply a tighter @Throttle().
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    CommonModule,
    // Domain events between modules (docs/adr/0004-api-structure.md).
    EventEmitterModule.forRoot(),
    QuotaModule,
    FeatureFlagsModule,
    InstanceSettingsModule,
    SessionCacheModule,
    ApiKeyAuthModule,
    RuntimeConfigModule,
    ContactModule,
    MailModule,
    AuthModule,
    AdminModule,
    EventsModule,
    UsersModule,
    MediaModule,
    GamesModule,
    ShowcaseModule,
    GamificationModule,
    BooksModule,
    MusicModule,
    PodcastsModule,
    LibraryModule,
    CreatorsModule,
    LinksModule,
    ImportModule,
    NotificationsModule,
    NotificationActionsModule,
    HomeScreenWidgetsModule,
    HealthModule,
    SocialModule,
    ReviewsModule,
    CommentsModule,
    ChatApiModule,
    ListsModule,
    ListWorksModule,
    SavedViewsModule,
    StarterModule,
    SearchModule,
    SessionTimerModule,
    StatsModule,
    NewsletterModule,
    MetricsModule,
    ApiKeysModule,
    PublicApiModule,
    EeModule,
  ],
  controllers: [],
  providers: [
    // Global guards run in this order. The throttle comes first so that a
    // request refused for want of a valid session counts against its IP too:
    // after the authentication, guessing tokens went unthrottled. It counts
    // by IP, so a signed-in user's budget is the same either way.
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RequestOriginGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    AdultImageKeysService,
    {
      provide: APP_INTERCEPTOR,
      useClass: NativeAppAdultImagesInterceptor,
    },
  ],
})
export class AppModule {}
