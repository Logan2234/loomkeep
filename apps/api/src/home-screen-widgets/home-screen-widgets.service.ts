import { ErrorCode } from "@loomkeep/shared/catalog";
import { type SessionDomain } from "@loomkeep/shared/contracts";
import { Domain, type MediaType } from "@loomkeep/shared/enums";
import { levelProgress, workPath } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { DAY_MS } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import { localDay, localDayOrUtc } from "../common/local-day.util";
import { XpService } from "../gamification/xp.service";
import { CalendarService } from "../library/calendar.service";
import type { CalendarEntryResponseDto } from "../library/dto/calendar-entry-response.dto";
import type { LibraryEntryResponseDto } from "../media/dto/library-entry-response.dto";
import { MediaBrowseService } from "../media/media-browse.service";
import { MediaEpisodesService } from "../media/media-episodes.service";
import { localizedTitle } from "../media/media-title.queries";
import { PodcastLibraryService } from "../podcasts/podcast-library.service";
import { PrismaService } from "../prisma/prisma.service";
import { SessionTimerService } from "../session-timer/session-timer.service";
import {
  computeStreak,
  isStreakSecuredToday,
} from "../stats/video-temporal.util";
import { DomainGateService } from "../users/domain-gate.service";
import { isSuspended } from "../users/suspension.util";
import { activityDates } from "../work/activity-dates.queries";
import { itemHref } from "../work/item-href.util";
import {
  type HomeScreenWidgetAddedDto,
  type HomeScreenWidgetFeedDto,
  type HomeScreenWidgetInProgressDto,
  type HomeScreenWidgetPart,
  type HomeScreenWidgetProgressionDto,
  type HomeScreenWidgetReleaseDto,
  type HomeScreenWidgetSessionDto,
  type HomeScreenWidgetShowDto,
  type HomeScreenWidgetStartTimerDto,
  type HomeScreenWidgetTimerDto,
  type HomeScreenWidgetWatchNextDto,
} from "./home-screen-widget.types";
import { signWidgetToken, verifyWidgetToken } from "./widget-token";

/** The most a 5 × 5 widget shows: 3 × 3 posters. */
const FEED_LENGTH = 9;
/** Shows read to find FEED_LENGTH with an episode left to watch. */
const SHOWS_SCANNED = 50;
/** Sessions read to find FEED_LENGTH distinct games and books. */
const SESSIONS_SCANNED = 40;

const mediaPath = (item: { type: MediaType; sourceId: string }) =>
  workPath({ domain: "MEDIA", type: item.type, sourceId: item.sourceId });

type Work = { title: string; coverUrl: string | null; path: string };
type ItemWithIds = {
  title: string;
  canonicalSource: string;
  externalIds: { source: string; externalId: string }[];
};

const gameWork = (item: ItemWithIds & { coverUrl: string | null }): Work => ({
  title: item.title,
  coverUrl: item.coverUrl,
  path: itemHref("GAMES", item),
});

const bookWork = (item: ItemWithIds & { coverUrl: string | null }): Work => ({
  title: item.title,
  coverUrl: item.coverUrl,
  path: itemHref("BOOKS", item),
});

const ENTRY_ITEM = { include: { externalIds: true } } as const;

/**
 * What the Android app's home-screen widgets (MOB-20) read and do, outside
 * the WebView: « En cours » (shows, with a button that marks the next episode
 * watched, games, books or podcasts), « Sorties », « Chrono » and its session
 * timer, « Série et niveau », and the latest additions under « Recherche ».
 */
@Injectable()
export class HomeScreenWidgetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaBrowse: MediaBrowseService,
    private readonly episodes: MediaEpisodesService,
    private readonly domains: DomainGateService,
    private readonly timers: SessionTimerService,
    private readonly xp: XpService,
    private readonly calendar: CalendarService,
    private readonly podcasts: PodcastLibraryService,
  ) {}

  token(userId: string, sessionId: string | undefined): { token: string } {
    // Only a browser session can hand its widgets a token: an API key has none.
    if (!sessionId) throw tokenInvalid(HttpStatus.FORBIDDEN);
    return { token: signWidgetToken({ userId, sessionId }) };
  }

  /** The account a widget acts for, while the session that gave it its token lasts. */
  async authenticate(token: string | undefined): Promise<string> {
    const claims = verifyWidgetToken(token ?? "");
    if (!claims) throw tokenInvalid(HttpStatus.UNAUTHORIZED);

    const session = await this.prisma.refreshToken.findFirst({
      where: {
        id: claims.sessionId,
        userId: claims.userId,
        expiresAt: { gt: new Date() },
      },
      select: { user: { select: { suspendedUntil: true } } },
    });

    if (!session || isSuspended(session.user)) {
      throw tokenInvalid(HttpStatus.UNAUTHORIZED);
    }

    return claims.userId;
  }

  /** Only the parts the placed widgets read: the rest stays empty. */
  async feed(
    userId: string,
    parts: ReadonlySet<HomeScreenWidgetPart>,
    lang?: string,
    acceptLanguage?: string,
  ): Promise<HomeScreenWidgetFeedDto> {
    const enabled = new Set(await this.domains.getEnabledDomains(userId));
    const [toWatch, releases, chrono, progression, added, inProgress] =
      await Promise.all([
        parts.has("toWatch") && enabled.has(Domain.MEDIA)
          ? this.toWatch(userId, lang)
          : [],
        parts.has("releases")
          ? this.calendar.getCalendar(userId, acceptLanguage).then((calendar) =>
              calendar
                .filter((entry) =>
                  entry.album
                    ? parts.has("albumReleases") && enabled.has(Domain.MUSIC)
                    : enabled.has(entry.game ? Domain.GAMES : Domain.MEDIA),
                )
                .slice(0, FEED_LENGTH)
                .map(toRelease),
            )
          : [],
        parts.has("timer") ? this.chrono(userId, enabled) : null,
        parts.has("progression") ? this.progression(userId) : null,
        parts.has("added") ? this.added(userId, enabled, lang) : [],
        parts.has("inProgress") ? this.inProgress(userId, enabled) : [],
      ]);
    return {
      enabledDomains: [...enabled],
      toWatch,
      releases,
      timer: chrono?.timer ?? null,
      sessions: chrono?.sessions ?? [],
      weekMinutes: chrono?.weekMinutes ?? 0,
      progression,
      added,
      inProgress,
    };
  }

  /**
   * Marks the episode the widget showed watched, if it's still the show's
   * next one: a widget drawn before the episode was watched elsewhere must
   * not log it twice.
   */
  async watchNext(
    userId: string,
    dto: HomeScreenWidgetWatchNextDto,
  ): Promise<void> {
    const entry = await this.mediaBrowse.getEntry(userId, dto.entryId);
    if (entry.progress?.nextEpisode?.episodeId !== dto.episodeId) return;
    await this.episodes.watchEpisode(userId, dto.episodeId, {});
  }

  startTimer(userId: string, dto: HomeScreenWidgetStartTimerDto) {
    return this.timers.start(userId, dto);
  }

  pauseTimer(userId: string) {
    return this.timers.pause(userId);
  }

  resumeTimer(userId: string) {
    return this.timers.resume(userId);
  }

  /** Saves the session as it stands: a book's pages are filled in from the app. */
  finishTimer(userId: string) {
    return this.timers.finish(userId, {});
  }

  private async toWatch(
    userId: string,
    lang?: string,
  ): Promise<HomeScreenWidgetShowDto[]> {
    const { items } = await this.mediaBrowse.listEntries(userId, {
      statuses: ["WATCHING", "REWATCHING"],
      types: ["SERIES", "ANIME"],
      page: 1,
      limit: SHOWS_SCANNED,
      lang,
    });
    return items
      .filter((entry) => entry.progress?.nextEpisode)
      .sort((a, b) => lastActivity(b) - lastActivity(a))
      .slice(0, FEED_LENGTH)
      .map((entry) => ({
        entryId: entry.id,
        title: entry.mediaItem.title,
        coverUrl: entry.mediaItem.coverUrl,
        path: mediaPath(entry.mediaItem),
        next: entry.progress!.nextEpisode!,
        watchedEpisodes: entry.progress!.watchedEpisodes,
        totalEpisodes: entry.progress!.totalEpisodes,
      }));
  }

  /** The running timer, the games and books it can start again, and the week's total. */
  private async chrono(userId: string, enabled: ReadonlySet<string>) {
    const games = enabled.has(Domain.GAMES);
    const books = enabled.has(Domain.BOOKS);
    const weekStart = new Date(Date.now() - 7 * DAY_MS);

    const [current, gameSessions, bookSessions, gameWeek, bookWeek] =
      await Promise.all([
        this.timers.current(userId),
        games
          ? this.prisma.gameSession.findMany({
              where: { gameEntry: { userId } },
              orderBy: { occurredAt: "desc" },
              take: SESSIONS_SCANNED,
              include: { gameEntry: { include: { gameItem: ENTRY_ITEM } } },
            })
          : [],
        books
          ? this.prisma.bookSession.findMany({
              where: { bookEntry: { userId } },
              orderBy: { occurredAt: "desc" },
              take: SESSIONS_SCANNED,
              include: { bookEntry: { include: { bookItem: ENTRY_ITEM } } },
            })
          : [],
        games
          ? this.prisma.gameSession.aggregate({
              where: { gameEntry: { userId }, occurredAt: { gte: weekStart } },
              _sum: { durationMinutes: true },
            })
          : null,
        books
          ? this.prisma.bookSession.aggregate({
              where: { bookEntry: { userId }, occurredAt: { gte: weekStart } },
              _sum: { durationMinutes: true },
            })
          : null,
      ]);

    const sessions: HomeScreenWidgetSessionDto[] = [
      ...gameSessions.map((session) => ({
        domain: Domain.GAMES as SessionDomain,
        entryId: session.gameEntryId,
        ...gameWork(session.gameEntry.gameItem),
        durationMinutes: session.durationMinutes,
        occurredAt: session.occurredAt.toISOString(),
      })),
      ...bookSessions.map((session) => ({
        domain: Domain.BOOKS as SessionDomain,
        entryId: session.bookEntryId,
        ...bookWork(session.bookEntry.bookItem),
        durationMinutes: session.durationMinutes,
        occurredAt: session.occurredAt.toISOString(),
      })),
    ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

    const seen = new Set(current ? [current.entryId] : []);
    const latest = sessions.filter((session) => {
      if (seen.has(session.entryId)) return false;
      seen.add(session.entryId);
      return true;
    });

    return {
      timer: current ? await this.timerWork(current) : null,
      sessions: latest.slice(0, FEED_LENGTH),
      weekMinutes:
        (gameWeek?._sum.durationMinutes ?? 0) +
        (bookWeek?._sum.durationMinutes ?? 0),
    };
  }

  private async timerWork(timer: {
    domain: SessionDomain;
    entryId: string;
    elapsedSeconds: number;
    pausedAt: string | null;
  }): Promise<HomeScreenWidgetTimerDto | null> {
    const work =
      timer.domain === Domain.GAMES
        ? await this.prisma.gameEntry
            .findUnique({
              where: { id: timer.entryId },
              include: { gameItem: ENTRY_ITEM },
            })
            .then((entry) => entry && gameWork(entry.gameItem))
        : await this.prisma.bookEntry
            .findUnique({
              where: { id: timer.entryId },
              include: { bookItem: ENTRY_ITEM },
            })
            .then((entry) => entry && bookWork(entry.bookItem));
    if (!work) return null;

    return {
      domain: timer.domain,
      entryId: timer.entryId,
      ...work,
      elapsedSeconds: timer.elapsedSeconds,
      paused: timer.pausedAt !== null,
    };
  }

  /** Level, streak and the week's active days, in the account's own time zone. */
  private async progression(
    userId: string,
  ): Promise<HomeScreenWidgetProgressionDto | null> {
    const xp = await this.xp.myXp(userId);
    if (xp === null) return null;

    const now = new Date();
    const [dates, user] = await Promise.all([
      activityDates(this.prisma, userId),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true },
      }),
    ]);
    // User.timezone is unvalidated (see local-day.util.ts): an invalid one
    // falls back to UTC, like everywhere else.
    const timezone =
      user && localDay(user.timezone, now) ? user.timezone : "UTC";
    const week = new Set(
      Array.from({ length: 7 }, (_, i) =>
        localDayOrUtc(timezone, new Date(now.getTime() - i * DAY_MS)),
      ),
    );
    const activeDays = [
      ...new Set(dates.map((date) => localDayOrUtc(timezone, date))),
    ]
      .filter((day) => week.has(day))
      .sort();

    return {
      xp,
      ...levelProgress(xp),
      streakDays: computeStreak(dates, now),
      streakSecuredToday: isStreakSecuredToday(dates, now),
      today: localDayOrUtc(timezone, now),
      activeDays,
    };
  }

  /** Up to a widget's worth of each domain. */
  private async inProgress(
    userId: string,
    enabled: ReadonlySet<string>,
  ): Promise<HomeScreenWidgetInProgressDto[]> {
    const latest = {
      orderBy: { updatedAt: "desc" as const },
      take: FEED_LENGTH,
    };
    const [games, books, podcasts] = await Promise.all([
      enabled.has(Domain.GAMES)
        ? this.prisma.gameEntry.findMany({
            where: { userId, status: { in: ["PLAYING", "ONGOING"] } },
            ...latest,
            include: { gameItem: ENTRY_ITEM },
          })
        : [],
      enabled.has(Domain.BOOKS)
        ? this.prisma.bookEntry.findMany({
            where: { userId, status: "READING" },
            ...latest,
            include: { bookItem: ENTRY_ITEM },
          })
        : [],
      enabled.has(Domain.PODCASTS) ? this.podcasts.listToListen(userId) : [],
    ]);

    return [
      ...games.map((entry) => ({
        domain: "GAMES" as const,
        ...gameWork(entry.gameItem),
        count: entry.playtimeMinutes,
        pageCount: null,
        latestEpisodeTitle: null,
      })),
      ...books.map((entry) => ({
        domain: "BOOKS" as const,
        ...bookWork(entry.bookItem),
        count: entry.currentPage,
        pageCount: entry.referencePageCount ?? entry.bookItem.pageCount,
        latestEpisodeTitle: null,
      })),
      ...podcasts.slice(0, FEED_LENGTH).map((entry) => ({
        domain: "PODCASTS" as const,
        title: entry.podcast.title,
        coverUrl: entry.podcast.coverUrl,
        path: workPath({
          domain: "PODCASTS",
          sourceId: entry.podcast.sourceId,
        }),
        count: entry.episodesToListen,
        pageCount: null,
        latestEpisodeTitle: entry.latestEpisodeTitle,
      })),
    ];
  }

  /** The latest works added to the library, every domain together. */
  private async added(
    userId: string,
    enabled: ReadonlySet<string>,
    lang = "en",
  ): Promise<HomeScreenWidgetAddedDto[]> {
    const latest = {
      orderBy: { createdAt: "desc" as const },
      take: FEED_LENGTH,
    };
    const [media, games, books, albums] = await Promise.all([
      enabled.has(Domain.MEDIA)
        ? this.prisma.mediaEntry.findMany({
            where: { userId },
            ...latest,
            include: {
              mediaItem: { include: { externalIds: true, translations: true } },
            },
          })
        : [],
      enabled.has(Domain.GAMES)
        ? this.prisma.gameEntry.findMany({
            where: { userId },
            ...latest,
            include: { gameItem: ENTRY_ITEM },
          })
        : [],
      enabled.has(Domain.BOOKS)
        ? this.prisma.bookEntry.findMany({
            where: { userId },
            ...latest,
            include: { bookItem: ENTRY_ITEM },
          })
        : [],
      enabled.has(Domain.MUSIC)
        ? this.prisma.musicEntry.findMany({
            where: { userId },
            ...latest,
            include: { musicItem: ENTRY_ITEM },
          })
        : [],
    ]);

    return [
      ...media.map((entry) => ({
        kind: entry.mediaItem.type,
        title: localizedTitle(entry.mediaItem, lang),
        coverUrl: entry.mediaItem.coverUrl,
        path: mediaPath({
          type: entry.mediaItem.type,
          sourceId: canonicalExternalId(
            entry.mediaItem,
            entry.mediaItem.externalIds,
          ),
        }),
        addedAt: entry.createdAt.toISOString(),
      })),
      ...games.map((entry) => ({
        kind: "GAME" as const,
        ...gameWork(entry.gameItem),
        addedAt: entry.createdAt.toISOString(),
      })),
      ...books.map((entry) => ({
        kind: "BOOK" as const,
        ...bookWork(entry.bookItem),
        addedAt: entry.createdAt.toISOString(),
      })),
      ...albums.map((entry) => ({
        kind: "ALBUM" as const,
        title: entry.musicItem.title,
        coverUrl: entry.musicItem.coverUrl,
        path: itemHref("MUSIC", entry.musicItem),
        addedAt: entry.createdAt.toISOString(),
      })),
    ]
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
      .slice(0, FEED_LENGTH);
  }
}

const lastActivity = (entry: LibraryEntryResponseDto) =>
  new Date(entry.lastWatchedAt ?? entry.updatedAt).getTime();

function toRelease(
  entry: CalendarEntryResponseDto,
): HomeScreenWidgetReleaseDto {
  const common = {
    seasonNumber: entry.seasonNumber,
    episodeNumber: entry.episodeNumber,
    airDate: entry.airDate,
    releasePrecision: entry.releasePrecision,
  };

  if (entry.game) {
    return {
      ...common,
      kind: "GAME",
      title: entry.game.title,
      coverUrl: entry.game.coverUrl,
      path: workPath({ domain: "GAMES", sourceId: entry.game.sourceId }),
    };
  }

  if (entry.album) {
    return {
      ...common,
      kind: "ALBUM",
      title: entry.album.title,
      coverUrl: entry.album.coverUrl,
      path: workPath({ domain: "MUSIC", sourceId: entry.album.sourceId }),
    };
  }

  const item = entry.mediaItem!;
  return {
    ...common,
    kind: item.type === "MOVIE" ? "MOVIE" : "EPISODE",
    title: item.title,
    coverUrl: item.coverUrl,
    path: mediaPath(item),
  };
}

const tokenInvalid = (status: HttpStatus) =>
  new AppException(status, ErrorCode.HomeScreenWidgetTokenInvalid);
