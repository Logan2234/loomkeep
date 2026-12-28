import { Domain } from "@loomkeep/shared/enums";
import { movieReleaseDates, movieReleaseInfo } from "@loomkeep/shared/rules";
import { Injectable } from "@nestjs/common";
import { addDays } from "../common/date.util";
import { canonicalExternalId } from "../common/external-id.util";
import { localDayOrUtc } from "../common/local-day.util";
import { toGameItemDto } from "../games/game-item.mapper";
import { toMediaItemDto } from "../media/media-item.mapper";
import { resolveWatchRegion } from "../media/watch-region.util";
import { PrismaService } from "../prisma/prisma.service";
import { DomainGateService } from "../users/domain-gate.service";
import type { CalendarEntryResponseDto } from "./dto/calendar-entry-response.dto";

/** How far ahead the calendar lists episodes: about six months. */
const EPISODE_WINDOW_DAYS = 183;
/**
 * Bounds the episode list for someone following many daily shows. A count
 * alone used to be the only bound (60): a few daily shows filled it within
 * days, hiding every later episode while films months away still showed.
 */
const MAX_EPISODES = 500;

/**
 * The release calendar: upcoming episodes, local movie releases and game
 * releases of what the user tracks, across domains. Read by the calendar
 * page, the public API, the home-screen widgets and the .ics feed.
 */
@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainGate: DomainGateService,
  ) {}

  /**
   * Upcoming local movie releases and episodes (air date today or later) of the series/anime the user
   * tracks, excluding dropped ones — the release calendar. Shows with muted
   * alerts stay listed: muting only silences the digest. Each carries the
   * show's backlog (`episodesBehind`), counted up to today so an episode
   * airing today is never its own backlog. "Today" is the user's, from
   * `User.timezone`, not the server's UTC day.
   */
  async getCalendar(
    userId: string,
    acceptLanguage?: string,
  ): Promise<CalendarEntryResponseDto[]> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        timezone: true,
        locale: true,
        preferences: { select: { watchRegion: true } },
      },
    });
    const domains = await this.domainGate.getEnabledDomains(userId);
    const hasMedia = domains.includes(Domain.MEDIA);
    const watchRegion = user.preferences?.watchRegion ?? null;
    const translations = {
      where: { locale: user.locale },
      select: { title: true },
    };
    const now = new Date();
    const today = localDayOrUtc(user.timezone, now);
    // Air dates are calendar days: bounded by the day itself, at midnight UTC.
    // The instant the user's day began would be cut to its UTC date.
    const todayDate = new Date(`${today}T00:00:00.000Z`);

    const episodes = hasMedia
      ? await this.prisma.episode.findMany({
          where: {
            airDate: {
              gte: todayDate,
              lt: addDays(todayDate, EPISODE_WINDOW_DAYS),
            },
            season: {
              mediaItem: {
                entries: { some: { userId, status: { not: "DROPPED" } } },
              },
            },
          },
          // Episodes sharing an air date (a binge drop) need a total order, or
          // Postgres returns them in any order: group by show, then S/E ascending.
          orderBy: [
            { airDate: "asc" },
            { season: { mediaItemId: "asc" } },
            { season: { number: "asc" } },
            { number: "asc" },
          ],
          take: MAX_EPISODES,
          include: {
            translations,
            season: {
              include: {
                mediaItem: {
                  include: {
                    externalIds: true,
                    translations,
                    // Unique per (userId, mediaItemId), and guaranteed to exist
                    // by the `where` above — this is the user's tracked entry.
                    entries: {
                      where: { userId },
                      select: { id: true, episodeAlertsMuted: true },
                    },
                  },
                },
              },
            },
          },
        })
      : [];

    const behind = await this.episodesBehind(
      userId,
      [...new Set(episodes.map((e) => e.season.mediaItemId))],
      todayDate,
    );

    const episodeEntries: CalendarEntryResponseDto[] = episodes.map(
      (episode) => ({
        mediaItem: toMediaItemDto(
          episode.season.mediaItem,
          episode.season.mediaItem.translations[0]?.title ?? undefined,
        ),
        game: null,
        album: null,
        entryId: episode.season.mediaItem.entries[0].id,
        episodeAlertsMuted:
          episode.season.mediaItem.entries[0].episodeAlertsMuted,
        episodesBehind: behind.get(episode.season.mediaItemId) ?? 0,
        seasonNumber: episode.season.number,
        episodeNumber: episode.number,
        episodeTitle: episode.translations[0]?.title ?? episode.title,
        ...(episode.episodeType === "finale" ? { seasonFinale: true } : {}),
        // airDate is guaranteed non-null by the `gte` filter above.
        airDate: episode.airDate!.toISOString(),
      }),
    );
    const movies = hasMedia
      ? await this.moviesStillToRelease(userId, today, user.locale)
      : [];
    const gameEntries = domains.includes(Domain.GAMES)
      ? await this.calendarGames(userId, today)
      : [];
    const albumEntries = domains.includes(Domain.MUSIC)
      ? await this.calendarAlbums(userId, today)
      : [];
    const movieEntries: CalendarEntryResponseDto[] = movies.flatMap((entry) => {
      const region = resolveWatchRegion(
        watchRegion ?? entry.movieReleaseRegion ?? undefined,
        acceptLanguage,
      );
      const release = movieReleaseInfo(
        movieReleaseDates(entry.mediaItem.movieReleaseDates),
        entry.mediaItem.status,
        region,
      );
      if (!release.localDate || release.localDate < today || !release.localType)
        return [];
      return [
        {
          mediaItem: toMediaItemDto(
            entry.mediaItem,
            entry.mediaItem.translations[0]?.title ?? undefined,
          ),
          game: null,
          album: null,
          entryId: entry.id,
          episodeAlertsMuted: !entry.movieReleaseReminderAt,
          episodesBehind: 0,
          seasonNumber: null,
          episodeNumber: null,
          episodeTitle: null,
          airDate: `${release.localDate}T00:00:00.000Z`,
          releaseRegion: region,
          releaseType: release.localType,
        },
      ];
    });
    return [
      ...episodeEntries,
      ...movieEntries,
      ...gameEntries,
      ...albumEntries,
    ].sort((a, b) => a.airDate.localeCompare(b.airDate));
  }

  /**
   * The tracked films with a cinema or digital release on or after `today`
   * in some country: a superset of those the calendar lists, since a film's
   * local date is the earliest of its region's. Filtered in SQL, so the
   * release dates of a whole film library aren't loaded on every call.
   */
  private async moviesStillToRelease(
    userId: string,
    today: string,
    locale: string,
  ) {
    const candidates = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT e.id
      FROM "MediaEntry" e
      JOIN "MediaItem" m ON m.id = e."mediaItemId"
      WHERE e."userId" = ${userId}
        AND e.status <> 'DROPPED'
        AND m.type = 'MOVIE'
        AND EXISTS (
          -- Postgres doesn't promise to test the type before expanding.
          SELECT 1 FROM jsonb_array_elements(
            CASE WHEN jsonb_typeof(m."movieReleaseDates") = 'array'
              THEN m."movieReleaseDates" ELSE '[]'::jsonb END
          ) r
          WHERE r->>'date' >= ${today} AND r->>'type' IN ('2', '3', '4')
        )
    `;
    if (candidates.length === 0) return [];

    return this.prisma.mediaEntry.findMany({
      where: { id: { in: candidates.map((c) => c.id) } },
      include: {
        mediaItem: {
          include: {
            externalIds: true,
            translations: { where: { locale }, select: { title: true } },
          },
        },
      },
    });
  }

  /**
   * Upcoming releases of the games the user tracks, when their day is known —
   * or their month, on its 1st. A vaguer date has no day to sit on.
   */
  private async calendarGames(
    userId: string,
    today: string,
  ): Promise<CalendarEntryResponseDto[]> {
    const entries = await this.prisma.gameEntry.findMany({
      where: {
        userId,
        status: { not: "DROPPED" },
        gameItem: {
          releaseDatePrecision: { in: ["DAY", "MONTH"] },
          releaseDate: { gte: new Date(`${today}T00:00:00.000Z`) },
        },
      },
      include: { gameItem: { include: { externalIds: true } } },
    });
    return entries.map((entry) => ({
      mediaItem: null,
      game: toGameItemDto(entry.gameItem),
      album: null,
      entryId: entry.id,
      episodeAlertsMuted: !entry.releaseReminderAt,
      episodesBehind: 0,
      seasonNumber: null,
      episodeNumber: null,
      episodeTitle: null,
      releasePrecision:
        entry.gameItem.releaseDatePrecision === "MONTH" ? "MONTH" : "DAY",
      // Non-null: guaranteed by the `gte` filter above.
      airDate: entry.gameItem.releaseDate!.toISOString(),
    }));
  }

  /**
   * Upcoming releases of the albums the user tracks (MUS-34), dated like
   * games: to the day, or to the month on its 1st.
   */
  private async calendarAlbums(
    userId: string,
    today: string,
  ): Promise<CalendarEntryResponseDto[]> {
    const entries = await this.prisma.musicEntry.findMany({
      where: {
        userId,
        status: { not: "DROPPED" },
        musicItem: {
          releaseDatePrecision: { in: ["DAY", "MONTH"] },
          releaseDate: { gte: new Date(`${today}T00:00:00.000Z`) },
        },
      },
      include: { musicItem: { include: { externalIds: true } } },
    });
    return entries.map(({ id, releaseReminderAt, musicItem }) => ({
      mediaItem: null,
      game: null,
      album: {
        id: musicItem.id,
        sourceId: canonicalExternalId(musicItem, musicItem.externalIds),
        title: musicItem.title,
        artists: musicItem.artists,
        coverUrl: musicItem.coverUrl,
      },
      entryId: id,
      episodeAlertsMuted: !releaseReminderAt,
      episodesBehind: 0,
      seasonNumber: null,
      episodeNumber: null,
      episodeTitle: null,
      releasePrecision:
        musicItem.releaseDatePrecision === "MONTH" ? "MONTH" : "DAY",
      // Non-null: guaranteed by the `gte` filter above.
      airDate: musicItem.releaseDate!.toISOString(),
    }));
  }

  /**
   * Per media: regular episodes aired before `before` (or undated, available
   * like in `computeProgress`) the user never
   * watched. Media with no backlog are absent from the map.
   */
  private async episodesBehind(
    userId: string,
    mediaItemIds: string[],
    before: Date,
  ): Promise<Map<string, number>> {
    if (mediaItemIds.length === 0) return new Map();

    const rows = await this.prisma.$queryRaw<
      { mediaItemId: string; behind: bigint }[]
    >`
      SELECT s."mediaItemId", COUNT(*) AS behind
      FROM "Season" s
      JOIN "Episode" e ON e."seasonId" = s.id
      WHERE s."mediaItemId" = ANY(${mediaItemIds})
        AND s.number > 0
        AND (e."airDate" IS NULL OR e."airDate" < ${before})
        AND NOT EXISTS (
          SELECT 1 FROM "EpisodeWatch" w
          WHERE w."episodeId" = e.id AND w."userId" = ${userId}
        )
      GROUP BY s."mediaItemId"
    `;
    return new Map(rows.map((r) => [r.mediaItemId, Number(r.behind)]));
  }
}
