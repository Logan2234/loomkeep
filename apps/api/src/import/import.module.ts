import { Module } from "@nestjs/common";
import { BooksModule } from "../books/books.module";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { EventsModule } from "../events/events.module";
import { GamesModule } from "../games/games.module";
import { GamificationModule } from "../gamification/gamification.module";
import { ListsModule } from "../lists/lists.module";
import { MailModule } from "../mail/mail.module";
import { MediaModule } from "../media/media.module";
import { MusicModule } from "../music/music.module";
import { AdminAlertModule } from "../notifications/admin-alert.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PodcastsModule } from "../podcasts/podcasts.module";
import { ReviewsModule } from "../reviews/reviews.module";
import { UserGatesModule } from "../users/user-gates.module";
import { ImportAlertService } from "./import-alert.service";
import { ImportJobService } from "./import-job.service";
import { ImportListWriter } from "./import-list.writer";
import { ImportReviewWriter } from "./import-review.writer";
import { ImportRunService } from "./import-run.service";
import { IMPORT_SOURCES, type ImportReq } from "./import-source";
import { ImportController } from "./import.controller";
import { BabelioImportSource } from "./sources/books/babelio.source";
import { GoodreadsImportSource } from "./sources/books/goodreads.source";
import { StoryGraphImportSource } from "./sources/books/storygraph.source";
import { CsvImportSource } from "./sources/csv/csv.source";
import { ImdbImportSource } from "./sources/imdb/imdb.source";
import { LetterboxdImportSource } from "./sources/letterboxd/letterboxd.source";
import { ListenBrainzImportSource } from "./sources/listenbrainz/listenbrainz.source";
import { MediaMatchResolver } from "./sources/media/media-match-resolver";
import { MyAnimeListMatchResolver } from "./sources/myanimelist/myanimelist-match-resolver";
import { MyAnimeListImportSource } from "./sources/myanimelist/myanimelist.source";
import { OpmlImportSource } from "./sources/opml/opml.source";
import { SimklImportSource } from "./sources/simkl/simkl.source";
import { SteamImportSource } from "./sources/steam/steam.source";
import { TmdbImportSource } from "./sources/tmdb/tmdb.source";
import { TraktImportSource } from "./sources/trakt/trakt.source";
import { TvTimeImportSource } from "./sources/tvtime/tvtime.source";

/**
 * The generic import framework: one controller + one async job engine, with a
 * pluggable {@link ImportReq} per source collected under {@link IMPORT_SOURCES}.
 * Sources reuse the domain modules' own item services rather than writing to
 * Prisma directly, so an import goes through the same on-demand cache path a
 * manual "track" does.
 */
@Module({
  imports: [
    MediaModule,
    BooksModule,
    MusicModule,
    PodcastsModule,
    GamesModule,
    UserGatesModule,
    ReviewsModule,
    EntitlementsModule,
    GamificationModule,
    EventsModule,
    NotificationsModule,
    ListsModule,
    MailModule,
    AdminAlertModule,
  ],
  controllers: [ImportController],
  exports: [ImportJobService],
  providers: [
    ImportJobService,
    ImportAlertService,
    ImportRunService,
    ImportReviewWriter,
    ImportListWriter,
    MediaMatchResolver,
    MyAnimeListMatchResolver,
    TvTimeImportSource,
    TraktImportSource,
    SimklImportSource,
    MyAnimeListImportSource,
    LetterboxdImportSource,
    ImdbImportSource,
    TmdbImportSource,
    StoryGraphImportSource,
    GoodreadsImportSource,
    BabelioImportSource,
    SteamImportSource,
    ListenBrainzImportSource,
    OpmlImportSource,
    CsvImportSource,
    {
      provide: IMPORT_SOURCES,
      useFactory: (...sources: ImportReq[]) => sources,
      inject: [
        TvTimeImportSource,
        TraktImportSource,
        SimklImportSource,
        MyAnimeListImportSource,
        LetterboxdImportSource,
        ImdbImportSource,
        TmdbImportSource,
        StoryGraphImportSource,
        GoodreadsImportSource,
        BabelioImportSource,
        SteamImportSource,
        ListenBrainzImportSource,
        OpmlImportSource,
        CsvImportSource,
      ],
    },
  ],
})
export class ImportModule {}
