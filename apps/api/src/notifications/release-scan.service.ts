import { isAlertEnabled } from "@loomkeep/shared/catalog";
import {
  DigestCadence,
  Domain,
  type MediaType,
  NotificationType,
  PodcastEpisodeType,
  type ReleaseDatePrecision,
} from "@loomkeep/shared/enums";
import {
  episodeCode,
  gameReleaseAlertDay,
  movieReleaseDates,
  movieReleaseInfo,
  workPath,
} from "@loomkeep/shared/rules";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import { Prisma } from "@prisma/client";
import { sinceDaysAgo, utcDateKey } from "../common/date.util";
import {
  CANONICAL_EXTERNAL_ID_SELECT,
  canonicalExternalId,
} from "../common/external-id.util";
import { markGameSagaMemberNotified } from "../games/game-saga-member.writer";
import { isDomainOffered } from "../instance-settings/instance-domains";
import { forEachIsolated } from "../jobs/for-each-isolated";
import { JOB_KEYS } from "../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../jobs/job-run.service";
import { MailService } from "../mail/mail.service";
import {
  LOCALIZED_TITLE_SELECT,
  localizedTitle,
} from "../media/media-title.queries";
import { markSagaMemberNotified } from "../media/saga-member.writer";
import { resolveWatchRegion } from "../media/watch-region.util";
import { PrismaService } from "../prisma/prisma.service";
import { preferencesOf } from "../users/preferences.util";
import { isSuspended } from "../users/suspension.util";
import { itemHref } from "../work/item-href.util";
import { readAlertPrefs } from "./alert-prefs.util";
import { NotificationAction, type PushAction } from "./notification-action";
import { type NotificationCopy, notificationCopy } from "./notification-copy";
import { NotificationService } from "./notification.service";
import {
  type NewEpisodeNotification,
  selectNewEpisodeNotifications,
} from "./notification.util";
import { parseReleaseKey, releaseKey } from "./release-dedupe-key.util";

/** How far back a scan looks, so following an old show never floods the feed. */
const WINDOW_DAYS = 14;

const SEQUEL_RECIPIENT = {
  user: {
    select: {
      id: true,
      email: true,
      locale: true,
      preferences: { select: { alertPrefs: true } },
      suspendedUntil: true,
    },
  },
} as const;

/**
 * Finds what came out for the people tracking it (episodes, films, games,
 * albums, podcast episodes, announced sequels) and records it as notification rows. Delivery
 * (push, mail) is `NotificationDigestService`'s.
 */
@Injectable()
export class ReleaseScanService {
  private readonly logger = new Logger(ReleaseScanService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobRuns: JobRunService,
    private readonly notifications: NotificationService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Hourly: scan every user with an episode digest enabled on some channel
   * and record any newly-aired episode as a ledger row. Delivery (push/mail)
   * is a separate concern, cadenced per user/channel — see
   * `NotificationDigestService`. Runs are idempotent (deduped by episode), so
   * overlapping or missed ticks are harmless.
   */
  @Cron(CronExpression.EVERY_HOUR, { name: JOB_KEYS.NOTIFICATIONS_SCAN })
  async scanAll(): Promise<number | JobSkipped> {
    return this.jobRuns.record(
      JOB_KEYS.NOTIFICATIONS_SCAN,
      () => this.runScanAll(),
      (created) =>
        created > 0 ? `${created} notification(s) created` : "Nothing new",
    );
  }

  private async runScanAll(): Promise<number> {
    // Alerts of a domain the instance no longer offers stop with it.
    const media = isDomainOffered(this.config, Domain.MEDIA);
    const games = isDomainOffered(this.config, Domain.GAMES);
    const music = isDomainOffered(this.config, Domain.MUSIC);
    const podcasts = isDomainOffered(this.config, Domain.PODCASTS);
    const scans: [name: string, run: () => Promise<number>][] = [];
    if (media) scans.push(["movies", () => this.scanMovies()]);
    if (games) scans.push(["games", () => this.scanGames()]);
    if (music) scans.push(["albums", () => this.scanAlbums()]);
    if (podcasts) scans.push(["podcasts", () => this.scanPodcasts()]);
    if (media) scans.push(["sequels", () => this.scanSagaSequels()]);
    if (games) scans.push(["game sequels", () => this.scanGameSagaSequels()]);
    if (media) scans.push(["episodes", () => this.scanEpisodes()]);
    let created = 0;
    // One scan failing (a malformed row, a saga) used to stop the ones after
    // it, every hour, the episodes last: each runs, and the run still fails.
    const run = await forEachIsolated(
      scans,
      async ([, scan]) => {
        created += await scan();
      },
      { logger: this.logger, label: ([name]) => `Release scan (${name})` },
    );

    if (run.failed > 0) {
      throw new Error(
        `${run.failed} release scan(s) failed, the others ran (${created} notification(s) created)`,
      );
    }

    return created;
  }

  /**
   * Episodes aired in the window, for everyone tracking their series, or for
   * one user. It starts from the episodes rather than from the accounts:
   * those aired in the last {@link WINDOW_DAYS} days are a small set that
   * doesn't grow with the user count, so the sweep is a fixed handful of
   * queries.
   */
  private async scanEpisodes(userId?: string): Promise<number> {
    const now = new Date();
    const since = sinceDaysAgo(now, WINDOW_DAYS);

    const episodes = await this.prisma.episode.findMany({
      where: {
        airDate: { gt: since, lte: now },
        season: {
          number: { gt: 0 },
          ...(userId && {
            mediaItem: {
              entries: { some: { userId, status: { not: "DROPPED" } } },
            },
          }),
        },
      },
      select: {
        id: true,
        number: true,
        ...LOCALIZED_TITLE_SELECT,
        episodeType: true,
        airDate: true,
        season: {
          select: {
            number: true,
            mediaItemId: true,
            mediaItem: {
              select: {
                ...LOCALIZED_TITLE_SELECT,
                type: true,
                ...CANONICAL_EXTERNAL_ID_SELECT,
              },
            },
          },
        },
      },
    });

    if (episodes.length === 0) {
      this.logger.debug("No episode aired in the window, nothing to scan");
      return 0;
    }

    const entries = await this.prisma.mediaEntry.findMany({
      where: {
        userId,
        mediaItemId: {
          in: [...new Set(episodes.map((e) => e.season.mediaItemId))],
        },
        status: { not: "DROPPED" },
        user: releaseAudience(Domain.MEDIA),
      },
      select: {
        userId: true,
        mediaItemId: true,
        createdAt: true,
        user: { select: { locale: true } },
      },
    });

    if (entries.length === 0) {
      this.logger.debug("No tracked entry for the aired episodes");
      return 0;
    }

    // Dedup is per (user, episode): keyed on dedupeKey alone, which is
    // episode-scoped, so this stays bounded by what was actually notified.
    const existing = await this.prisma.notification.findMany({
      where: {
        userId,
        dedupeKey: { in: episodes.map((e) => releaseKey("episode", e.id)) },
      },
      select: { userId: true, dedupeKey: true },
    });
    const alreadyNotified = new Set(
      existing.map((n) => `${n.userId}|${parseReleaseKey(n.dedupeKey)!.id}`),
    );

    const episodesByMediaItem = new Map<string, typeof episodes>();

    for (const episode of episodes) {
      const bucket = episodesByMediaItem.get(episode.season.mediaItemId) ?? [];
      bucket.push(episode);
      episodesByMediaItem.set(episode.season.mediaItemId, bucket);
    }

    const rows: Prisma.NotificationCreateManyInput[] = [];
    const users = new Set<string>();

    for (const entry of entries) {
      const candidates = episodesByMediaItem.get(entry.mediaItemId) ?? [];
      const toCreate = selectNewEpisodeNotifications(
        candidates.map((e) => ({
          episodeId: e.id,
          // Non-null: guaranteed by the `airDate` filter above.
          airDate: e.airDate!,
          seasonNumber: e.season.number,
          episodeNumber: e.number,
          episodeTitle: localizedTitle(e, entry.user.locale),
          seasonFinale: e.episodeType === "finale",
          mediaTitle: localizedTitle(e.season.mediaItem, entry.user.locale),
          mediaType: e.season.mediaItem.type as MediaType,
          sourceId: canonicalExternalId(
            e.season.mediaItem,
            e.season.mediaItem.externalIds,
          ),
          trackedSince: entry.createdAt,
        })),
        {
          since,
          now,
          // The util keys on bare episode ids, so it gets this user's slice.
          alreadyNotified: new Set(
            candidates
              .map((e) => e.id)
              .filter((id) => alreadyNotified.has(`${entry.userId}|${id}`)),
          ),
        },
      );

      if (toCreate.length === 0) continue;

      users.add(entry.userId);
      rows.push(...episodeNotificationRows(entry.userId, toCreate));
    }

    if (rows.length === 0) {
      // No new notifications is the common case; keep it at debug level so the
      // hourly run is observable when wanted without spamming prod logs.
      this.logger.debug(
        `Scanned ${episodes.length} aired episode(s), nothing new`,
      );
      return 0;
    }

    await this.prisma.notification.createMany({
      data: rows,
      skipDuplicates: true,
    });
    this.logger.log(
      `Created ${rows.length} notification(s) across ${users.size} user(s)`,
    );

    return rows.length;
  }

  /**
   * Works the refresh job saw join a saga already saved (see SagaSyncService):
   * tells everyone who finished part of that saga, unless they already track
   * the new work. Each announcement goes out once.
   */
  private async scanSagaSequels(): Promise<number> {
    const announced = await this.prisma.sagaMember.findMany({
      where: { announcedAt: { not: null }, notifiedAt: null },
      include: { saga: { select: { title: true, translations: true } } },
    });
    let created = 0;

    for (const work of announced) {
      // An 18+ work would need each recipient's age gate: left unannounced.
      const recipients = work.isAdult
        ? []
        : await this.prisma.mediaEntry.findMany({
            where: {
              finishedAt: { not: null },
              status: { not: "DROPPED" },
              mediaItem: { sagaKey: work.sagaKey },
              user: {
                enabledDomains: { has: "MEDIA" },
                entries: {
                  none: {
                    mediaItem: {
                      externalIds: {
                        some: {
                          source: work.source,
                          type: work.type,
                          externalId: work.sourceId,
                        },
                      },
                    },
                  },
                },
              },
            },
            distinct: ["userId"],
            select: SEQUEL_RECIPIENT,
          });
      created += await this.announceSequel(
        {
          ...work,
          sagaTitle: work.saga.title,
          translations: work.saga.translations,
        },
        recipients.map((r) => r.user),
        workPath({ domain: "MEDIA", type: work.type, sourceId: work.sourceId }),
        (copy) => ({
          action: NotificationAction.PLAN_WORK,
          label: copy.pushActions.planMedia,
          target: {
            domain: "media",
            source: work.source,
            type: work.type,
            sourceId: work.sourceId,
          },
        }),
      );

      await markSagaMemberNotified(this.prisma, work.id);
    }

    return created;
  }

  /** The same alert for a game announced in a series: its finishers are told. */
  private async scanGameSagaSequels(): Promise<number> {
    const announced = await this.prisma.gameSagaMember.findMany({
      where: { announcedAt: { not: null }, notifiedAt: null },
      include: { saga: { select: { title: true } } },
    });
    let created = 0;

    for (const game of announced) {
      // An 18+ game would need each recipient's age gate: left unannounced.
      const recipients = game.isAdult
        ? []
        : await this.prisma.gameEntry.findMany({
            where: {
              finishedAt: { not: null },
              status: { not: "DROPPED" },
              gameItem: { sagaKey: game.sagaKey },
              user: {
                enabledDomains: { has: "GAMES" },
                gameEntries: {
                  none: {
                    gameItem: {
                      externalIds: {
                        some: { source: "IGDB", externalId: game.sourceId },
                      },
                    },
                  },
                },
              },
            },
            distinct: ["userId"],
            select: SEQUEL_RECIPIENT,
          });

      created += await this.announceSequel(
        { ...game, sagaTitle: game.saga.title },
        recipients.map((r) => r.user),
        workPath({ domain: "GAMES", sourceId: game.sourceId }),
        (copy) => ({
          action: NotificationAction.PLAN_WORK,
          label: copy.pushActions.planGame,
          target: { domain: "game", sourceId: game.sourceId },
        }),
      );

      await markGameSagaMemberNotified(this.prisma, game.id);
    }

    return created;
  }

  /** Rings, pushes and, when switched on, emails each finisher of the saga. */
  private async announceSequel(
    work: {
      title: string;
      sagaKey: string;
      sourceId: string;
      sagaTitle: string;
      /** A film saga's: IGDB's series have none. */
      translations?: {
        locale: string;
        title: string;
        memberTitles: Prisma.JsonValue;
      }[];
      coverUrl?: string | null;
    },
    recipients: {
      id: string;
      email: string;
      locale: string;
      preferences: { alertPrefs: unknown } | null;
      suspendedUntil: Date | null;
    }[],
    url: string,
    /** The push's button adding the work to the recipient's to-do status. */
    plan: (copy: NotificationCopy) => PushAction,
  ): Promise<number> {
    let created = 0;

    for (const user of recipients) {
      const translation = work.translations?.find(
        (t) => t.locale === user.locale,
      );
      const titles = translation?.memberTitles as
        Record<string, string> | undefined;
      const title = titles?.[work.sourceId] ?? work.title;
      const sagaTitle = translation?.title ?? work.sagaTitle;
      const isNew = await this.notifications.create({
        userId: user.id,
        type: NotificationType.SAGA_SEQUEL_ANNOUNCED,
        title,
        pushPoster: work.coverUrl,
        body: notificationCopy(user.locale).sagaSequel(sagaTitle),
        url,
        dedupeKey: `saga-sequel:${work.sagaKey}:${work.sourceId}`,
        data: { sagaKey: work.sagaKey, sagaTitle },
        pushActions: (copy) => [plan(copy)],
      });
      // Already announced to this user: a scan that failed before recording
      // `notifiedAt` is retried hourly, and must not email them again.
      if (!isNew) continue;
      created++;

      if (
        !isSuspended(user) &&
        isAlertEnabled(
          readAlertPrefs(user.preferences?.alertPrefs ?? {}),
          NotificationType.SAGA_SEQUEL_ANNOUNCED,
          "email",
        )
      ) {
        try {
          await this.mail.send(
            "sagaSequel",
            user,
            title,
            sagaTitle,
            url,
            work.coverUrl ?? null,
          );
        } catch (err) {
          this.logger.error(`Sequel email failed for ${user.id}`, err);
        }
      }
    }

    return created;
  }

  private async scanMovies(userId?: string): Promise<number> {
    const now = new Date();
    const since = utcDateKey(sinceDaysAgo(now, WINDOW_DAYS));
    const today = utcDateKey(now);
    const entries = await this.prisma.mediaEntry.findMany({
      where: {
        userId,
        movieReleaseReminderAt: { not: null },
        status: { not: "DROPPED" },
        mediaItem: { type: "MOVIE" },
        user: releaseAudience(Domain.MEDIA),
      },
      // The window can't be filtered here: which release counts depends on
      // each user's region, read from the JSON of every country's dates.
      select: {
        userId: true,
        mediaItemId: true,
        movieReleaseRegion: true,
        movieReleaseReminderAt: true,
        mediaItem: {
          select: {
            ...LOCALIZED_TITLE_SELECT,
            type: true,
            status: true,
            movieReleaseDates: true,
            ...CANONICAL_EXTERNAL_ID_SELECT,
          },
        },
        user: {
          select: {
            locale: true,
            preferences: { select: { watchRegion: true } },
          },
        },
      },
    });
    const rows: Prisma.NotificationCreateManyInput[] = entries.flatMap(
      (entry) => {
        const region = resolveWatchRegion(
          entry.user.preferences?.watchRegion ??
            entry.movieReleaseRegion ??
            undefined,
          undefined,
        );
        const release = movieReleaseInfo(
          movieReleaseDates(entry.mediaItem.movieReleaseDates),
          entry.mediaItem.status,
          region,
          now,
        );
        if (
          !entry.movieReleaseReminderAt ||
          !release.localDate ||
          release.localDate <= since ||
          release.localDate > today ||
          release.localDate < utcDateKey(entry.movieReleaseReminderAt)
        )
          return [];
        const body = notificationCopy(entry.user.locale).movieRelease(
          release.localType!,
          region,
        );
        return [
          {
            userId: entry.userId,
            type: NotificationType.NEW_MOVIE,
            title: localizedTitle(entry.mediaItem, entry.user.locale),
            body,
            url: itemHref("MEDIA", entry.mediaItem),
            dedupeKey: releaseKey("movie", entry.mediaItemId),
            data: {
              airDate: `${release.localDate}T00:00:00.000Z`,
              mediaItemId: entry.mediaItemId,
              region,
              releaseType: release.localType,
            },
          },
        ];
      },
    );
    return this.createRows(rows);
  }

  /**
   * Releases of the games their players asked to be told about, on the day —
   * or on the 1st, for a game dated to a month. A vaguer date alerts nothing
   * until IGDB narrows it.
   */
  private async scanGames(userId?: string): Promise<number> {
    const now = new Date();
    const entries = await this.prisma.gameEntry.findMany({
      where: {
        ...reminderWhere(Domain.GAMES, userId),
        gameItem: releasedInWindow(now),
      },
      include: {
        gameItem: { include: { externalIds: true } },
        user: { select: { locale: true } },
      },
    });
    return this.createRows(
      entries.flatMap((entry) =>
        datedReleaseRows(entry, entry.gameItem, now, {
          type: NotificationType.NEW_GAME,
          body: (copy, monthOnly) => copy.gameRelease(monthOnly),
          url: itemHref("GAMES", entry.gameItem),
          dedupeKey: releaseKey("game", entry.gameItemId),
          data: { gameItemId: entry.gameItemId },
        }),
      ),
    );
  }

  /**
   * Releases of the albums their listeners asked to be told about (MUS-34),
   * on the day or, for an album dated to a month, on the 1st, like games.
   */
  private async scanAlbums(userId?: string): Promise<number> {
    const now = new Date();
    const entries = await this.prisma.musicEntry.findMany({
      where: {
        ...reminderWhere(Domain.MUSIC, userId),
        musicItem: releasedInWindow(now),
      },
      include: {
        musicItem: { include: { externalIds: true } },
        user: { select: { locale: true } },
      },
    });
    return this.createRows(
      entries.flatMap((entry) =>
        datedReleaseRows(entry, entry.musicItem, now, {
          type: NotificationType.NEW_ALBUM,
          body: (copy, monthOnly) =>
            copy.albumRelease(entry.musicItem.artists.join(", "), monthOnly),
          url: itemHref("MUSIC", entry.musicItem),
          dedupeKey: releaseKey("album", entry.musicItemId),
          data: { musicItemId: entry.musicItemId },
        }),
      ),
    );
  }

  /**
   * The episodes out since the member turned a podcast's bell on, for
   * everyone or one user. A row per episode: the digest folds them by show.
   */
  private async scanPodcasts(userId?: string): Promise<number> {
    const now = new Date();
    const entries = await this.prisma.podcastEntry.findMany({
      where: {
        userId,
        episodeAlertsAt: { not: null },
        status: { not: "DROPPED" },
        user: releaseAudience(Domain.PODCASTS),
      },
      select: {
        userId: true,
        podcastItemId: true,
        episodeAlertsAt: true,
        podcastItem: {
          select: {
            id: true,
            title: true,
            ...CANONICAL_EXTERNAL_ID_SELECT,
            episodes: {
              where: {
                publishedAt: { gt: sinceDaysAgo(now, WINDOW_DAYS), lte: now },
                type: { not: PodcastEpisodeType.TRAILER },
              },
              orderBy: { publishedAt: "asc" },
              select: { id: true, title: true, publishedAt: true },
            },
          },
        },
      },
    });
    return this.createRows(
      entries.flatMap(({ podcastItem: show, ...entry }) =>
        show.episodes
          .filter((episode) => episode.publishedAt > entry.episodeAlertsAt!)
          .map((episode) => ({
            userId: entry.userId,
            type: NotificationType.NEW_PODCAST_EPISODE,
            title: show.title,
            body: episode.title,
            url: itemHref("PODCASTS", show),
            dedupeKey: releaseKey("podcast", episode.id),
            data: {
              airDate: episode.publishedAt.toISOString(),
              podcastItemId: entry.podcastItemId,
            },
          })),
      ),
    );
  }

  /** Writes the rows not already there; resolves to how many were new. */
  private async createRows(
    rows: Prisma.NotificationCreateManyInput[],
  ): Promise<number> {
    if (rows.length === 0) return 0;
    const created = await this.prisma.notification.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return created.count;
  }

  /**
   * The same scans for one user, asked for from the app rather than waited
   * for. Announced sequels stay with the hourly sweep. Returns how many
   * notifications were created.
   */
  async scan(userId: string): Promise<number> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        enabledDomains: true,
        preferences: { select: { notifyPush: true, notifyEmail: true } },
      },
    });
    const prefs = preferencesOf(user?.preferences);

    // Nothing to deliver: release rows only ever feed the digest, never the
    // in-app bell (see the model comment on Notification).
    if (
      !user ||
      (prefs.notifyPush === DigestCadence.DISABLED &&
        prefs.notifyEmail === DigestCadence.DISABLED)
    ) {
      return 0;
    }

    const wants = (domain: Domain) =>
      user.enabledDomains.includes(domain) &&
      isDomainOffered(this.config, domain);
    let created = 0;
    if (wants(Domain.GAMES)) created += await this.scanGames(userId);
    if (wants(Domain.MUSIC)) created += await this.scanAlbums(userId);
    if (wants(Domain.PODCASTS)) created += await this.scanPodcasts(userId);

    if (wants(Domain.MEDIA)) {
      created += await this.scanMovies(userId);
      created += await this.scanEpisodes(userId);
    }

    return created;
  }
}

/** The accounts release alerts go to: the domain on, and a digest to carry them. */
function releaseAudience(domain: Domain) {
  return {
    enabledDomains: { has: domain },
    preferences: {
      OR: [
        { notifyPush: { not: DigestCadence.DISABLED } },
        { notifyEmail: { not: DigestCadence.DISABLED } },
      ],
    },
  } satisfies Prisma.UserWhereInput;
}

/** The game or album entries whose owner asked to be told of the release. */
function reminderWhere(domain: Domain, userId: string | undefined) {
  return {
    userId,
    releaseReminderAt: { not: null },
    status: { not: "DROPPED" as const },
    user: releaseAudience(domain),
  };
}

/** The games or albums out in the window, by a date precise enough to alert on. */
function releasedInWindow(now: Date) {
  return {
    releaseDatePrecision: { in: ["DAY" as const, "MONTH" as const] },
    releaseDate: { gt: sinceDaysAgo(now, WINDOW_DAYS), lte: now },
  };
}

/** The ledger row of a game or album due now for this entry's owner, or none. */
function datedReleaseRows(
  entry: {
    userId: string;
    releaseReminderAt: Date | null;
    user: { locale: string };
  },
  item: {
    title: string;
    releaseDate: Date | null;
    releaseDatePrecision: ReleaseDatePrecision | null;
  },
  now: Date,
  alert: {
    type: NotificationType;
    body: (copy: NotificationCopy, monthOnly: boolean) => string;
    url: string;
    dedupeKey: string;
    data: Record<string, string>;
  },
): Prisma.NotificationCreateManyInput[] {
  const day = gameReleaseAlertDay(
    item.releaseDate ? utcDateKey(item.releaseDate) : null,
    item.releaseDatePrecision,
  );
  if (
    !day ||
    day > utcDateKey(now) ||
    day < utcDateKey(entry.releaseReminderAt!)
  )
    return [];
  return [
    {
      userId: entry.userId,
      type: alert.type,
      title: item.title,
      body: alert.body(
        notificationCopy(entry.user.locale),
        item.releaseDatePrecision === "MONTH",
      ),
      url: alert.url,
      dedupeKey: alert.dedupeKey,
      data: { airDate: `${day}T00:00:00.000Z`, ...alert.data },
    },
  ];
}

/** The ledger rows one user's newly-aired episodes turn into. */
function episodeNotificationRows(
  userId: string,
  toCreate: NewEpisodeNotification[],
): Prisma.NotificationCreateManyInput[] {
  return toCreate.map((n) => ({
    userId,
    type: NotificationType.NEW_EPISODE,
    title: n.mediaTitle,
    body: notificationBody(n),
    url: notificationUrl(n),
    dedupeKey: releaseKey("episode", n.episodeId),
    data: {
      airDate: n.airDate.toISOString(),
      ...(n.seasonFinale ? { seasonFinale: true } : {}),
    },
  }));
}

/** Digest body: `S01E02 · Title` (title suffix only when known). */
function notificationBody(n: NewEpisodeNotification): string {
  return `${episodeCode(n.seasonNumber, n.episodeNumber)}${n.episodeTitle ? " · " + n.episodeTitle : ""}`;
}

/** Deep link to the media detail page for a notification. */
function notificationUrl(n: NewEpisodeNotification): string {
  return workPath({ domain: "MEDIA", type: n.mediaType, sourceId: n.sourceId });
}
