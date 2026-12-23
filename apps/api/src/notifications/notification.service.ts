import {
  ALERTS,
  ErrorCode,
  isAlertEnabled,
  isAlertToggleable,
} from "@loomkeep/shared/catalog";
import {
  episodeCode,
  type PagedResult,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import {
  DigestCadence,
  Domain,
  type MediaType,
  NotificationType,
} from "@loomkeep/shared/enums";
import {
  gameReleaseAlertDay,
  movieReleaseDates,
  movieReleaseInfo,
  workPath,
} from "@loomkeep/shared/rules";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import { type Notification, Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { sinceDaysAgo, utcDateKey } from "../common/date.util";
import {
  CANONICAL_EXTERNAL_ID_SELECT,
  canonicalExternalId,
} from "../common/external-id.util";
import { jsonObject, toJsonInput } from "../common/json.util";
import { type ParsedPage, toPagedResult } from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { markGameSagaMemberNotified } from "../games/game-saga-member.writer";
import { isDomainOffered } from "../instance-settings/instance-domains";
import { forEachIsolated } from "../jobs/for-each-isolated";
import { JOB_KEYS } from "../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../jobs/job-run.service";
import { MailService } from "../mail/mail.service";
import { markSagaMemberNotified } from "../media/saga-member.writer";
import { resolveWatchRegion } from "../media/watch-region.util";
import { PrismaService } from "../prisma/prisma.service";
import { preferencesOf } from "../users/preferences.util";
import { isSuspended } from "../users/suspension.util";
import { markNotificationsSeen } from "../users/user.writer";
import { itemHref } from "../work/item-href.util";
import { readAlertPrefs } from "./alert-prefs.util";
import type { NotificationCountsResponseDto } from "./dto/notification-counts-response.dto";
import type { NotificationResponseDto } from "./dto/notification-response.dto";
import { NotificationAction, type PushAction } from "./notification-action";
import { type NotificationCopy, notificationCopy } from "./notification-copy";
import {
  type NewEpisodeNotification,
  selectNewEpisodeNotifications,
} from "./notification.util";
import { avatarPath } from "./push-image";
import type { PushPayload } from "./push.service";
import { PushService } from "./push.service";

/** How far back a scan looks, so following an old show never floods the feed. */
const WINDOW_DAYS = 14;
/** Rows that only feed the push/email digest. */
const RELEASE_TYPES: NotificationType[] = [
  NotificationType.NEW_EPISODE,
  NotificationType.NEW_MOVIE,
  NotificationType.NEW_GAME,
  NotificationType.NEW_ALBUM,
];
/** Kinds excluded from the bell feed: releases (push/email only) and FOLLOW_REQUEST (superseded by the live, actionable `Follow` list). */
const FEED_EXCLUDED_TYPES: NotificationType[] = [
  ...RELEASE_TYPES,
  NotificationType.FOLLOW_REQUEST,
];
/** How long a read entry stays in the history. */
const READ_RETENTION_DAYS = 90;
/**
 * How long a release row is kept. It must outlast the scan's window, or the
 * next scan would recreate it and send the release again; by then even a
 * weekly digest has gone out.
 */
const RELEASE_RETENTION_DAYS = 30;
const NOTIFICATIONS_PURGE_CRON = "0 7 * * *";

type CreateNotificationInput = {
  /** A work's poster beside the Android app's notification; never an 18+ work's. */
  pushPoster?: string | null;
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  url?: string | null;
  dedupeKey?: string | null;
  /** The member a social notification is about: erased with their account. */
  actorId?: string;
  data?: Record<string, unknown>;
  /** Its push's buttons on the Android app (MOB-17); "Mark as read" by default. */
  pushActions?: (copy: NotificationCopy) => PushAction[];
};

/** Digest body: `S01E02 · Title` (title suffix only when known). */
function notificationBody(n: NewEpisodeNotification): string {
  return `${episodeCode(n.seasonNumber, n.episodeNumber)}${n.episodeTitle ? " · " + n.episodeTitle : ""}`;
}

/** Deep link to the media detail page for a notification. */
function notificationUrl(n: NewEpisodeNotification): string {
  return workPath({ domain: "MEDIA", type: n.mediaType, sourceId: n.sourceId });
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobRuns: JobRunService,
    private readonly events: EventsGateway,
    private readonly push: PushService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * The copy bundle for whoever is about to receive a notification.
   *
   * Centralised here because a notification's text is persisted at creation
   * time, so every caller writing static prose needs the recipient's stored
   * locale — one lookup, one place, rather than five.
   */
  async copyFor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { locale: true },
    });
    return notificationCopy(user?.locale);
  }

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

  /**
   * The hourly sweep, driven by the episodes rather than by the users.
   *
   * It used to loop over every account with a digest enabled and run `scan`
   * for each — one joined episode query per user per hour, almost always
   * returning nothing. Episodes that aired in the last {@link WINDOW_DAYS}
   * days are a small set *globally* and don't grow with the user count, so
   * starting from them turns the whole sweep into a fixed handful of queries.
   *
   * `scan` itself stays as it is: one user asking for a refresh really does
   * want the narrow query.
   */
  private async runScanAll(): Promise<number> {
    // Alerts of a domain the instance no longer offers stop with it.
    const media = isDomainOffered(this.config, Domain.MEDIA);
    const games = isDomainOffered(this.config, Domain.GAMES);
    const music = isDomainOffered(this.config, Domain.MUSIC);
    const scans: [name: string, run: () => Promise<number>][] = [];
    if (media) scans.push(["movies", () => this.scanMovies()]);
    if (games) scans.push(["games", () => this.scanGames()]);
    if (music) scans.push(["albums", () => this.scanAlbums()]);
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

  /** Episodes aired in the window, for everyone tracking their series. */
  private async scanEpisodes(): Promise<number> {
    const now = new Date();
    const since = sinceDaysAgo(now, WINDOW_DAYS);

    const episodes = await this.prisma.episode.findMany({
      where: {
        airDate: { gt: since, lte: now },
        season: { number: { gt: 0 } },
      },
      select: {
        id: true,
        number: true,
        title: true,
        episodeType: true,
        airDate: true,
        season: {
          select: {
            number: true,
            mediaItemId: true,
            mediaItem: {
              select: {
                title: true,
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

    // Who tracks those media — the digest and domain gates are the same ones
    // `scan` applies per user, pushed into the query.
    const entries = await this.prisma.mediaEntry.findMany({
      where: {
        mediaItemId: {
          in: [...new Set(episodes.map((e) => e.season.mediaItemId))],
        },
        status: { not: "DROPPED" },
        user: {
          preferences: {
            OR: [
              { notifyPush: { not: DigestCadence.DISABLED } },
              { notifyEmail: { not: DigestCadence.DISABLED } },
            ],
          },
          enabledDomains: { has: "MEDIA" },
        },
      },
      select: { userId: true, mediaItemId: true, createdAt: true },
    });

    if (entries.length === 0) {
      this.logger.debug("No tracked entry for the aired episodes");
      return 0;
    }

    // Dedup is per (user, episode): keyed on dedupeKey alone, which is
    // episode-scoped, so this stays bounded by what was actually notified.
    const existing = await this.prisma.notification.findMany({
      where: { dedupeKey: { in: episodes.map((e) => `episode:${e.id}`) } },
      select: { userId: true, dedupeKey: true },
    });
    const alreadyNotified = new Set(
      existing.map(
        (n) => `${n.userId}|${n.dedupeKey!.slice("episode:".length)}`,
      ),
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
          episodeTitle: e.title,
          seasonFinale: e.episodeType === "finale",
          mediaTitle: e.season.mediaItem.title,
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
      rows.push(...this.episodeNotificationRows(entry.userId, toCreate));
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
      include: { saga: { select: { title: true } } },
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
            select: {
              user: {
                select: {
                  id: true,
                  email: true,
                  locale: true,
                  preferences: { select: { alertPrefs: true } },
                  suspendedUntil: true,
                },
              },
            },
          });
      created += await this.announceSequel(
        { ...work, sagaTitle: work.saga.title },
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
            select: {
              user: {
                select: {
                  id: true,
                  email: true,
                  locale: true,
                  preferences: { select: { alertPrefs: true } },
                  suspendedUntil: true,
                },
              },
            },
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
      const isNew = await this.create({
        userId: user.id,
        type: NotificationType.SAGA_SEQUEL_ANNOUNCED,
        title: work.title,
        pushPoster: work.coverUrl,
        body: notificationCopy(user.locale).sagaSequel(work.sagaTitle),
        url,
        dedupeKey: `saga-sequel:${work.sagaKey}:${work.sourceId}`,
        data: { sagaKey: work.sagaKey, sagaTitle: work.sagaTitle },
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
          await this.mail.sendSagaSequel(user, work.title, work.sagaTitle, url);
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
        user: {
          enabledDomains: { has: "MEDIA" },
          preferences: {
            OR: [
              { notifyPush: { not: DigestCadence.DISABLED } },
              { notifyEmail: { not: DigestCadence.DISABLED } },
            ],
          },
        },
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
            title: true,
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
            title: entry.mediaItem.title,
            body,
            url: itemHref("MEDIA", entry.mediaItem),
            dedupeKey: `movie:${entry.mediaItemId}`,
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
    if (rows.length === 0) return 0;
    const created = await this.prisma.notification.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return created.count;
  }

  /**
   * Releases of the games their players asked to be told about, on the day —
   * or on the 1st, for a game dated to a month. A vaguer date alerts nothing
   * until IGDB narrows it.
   */
  private async scanGames(userId?: string): Promise<number> {
    const now = new Date();
    const since = sinceDaysAgo(now, WINDOW_DAYS);
    const today = utcDateKey(now);
    const entries = await this.prisma.gameEntry.findMany({
      where: {
        userId,
        releaseReminderAt: { not: null },
        status: { not: "DROPPED" },
        gameItem: {
          releaseDatePrecision: { in: ["DAY", "MONTH"] },
          releaseDate: { gt: since, lte: now },
        },
        user: {
          enabledDomains: { has: "GAMES" },
          preferences: {
            OR: [
              { notifyPush: { not: DigestCadence.DISABLED } },
              { notifyEmail: { not: DigestCadence.DISABLED } },
            ],
          },
        },
      },
      include: {
        gameItem: { include: { externalIds: true } },
        user: { select: { locale: true } },
      },
    });
    const rows: Prisma.NotificationCreateManyInput[] = entries.flatMap(
      (entry) => {
        const { gameItem } = entry;
        const day = gameReleaseAlertDay(
          gameItem.releaseDate ? utcDateKey(gameItem.releaseDate) : null,
          gameItem.releaseDatePrecision,
        );
        if (!day || day > today || day < utcDateKey(entry.releaseReminderAt!))
          return [];
        return [
          {
            userId: entry.userId,
            type: NotificationType.NEW_GAME,
            title: gameItem.title,
            body: notificationCopy(entry.user.locale).gameRelease(
              gameItem.releaseDatePrecision === "MONTH",
            ),
            url: itemHref("GAMES", gameItem),
            dedupeKey: `game:${entry.gameItemId}`,
            data: {
              airDate: `${day}T00:00:00.000Z`,
              gameItemId: entry.gameItemId,
            },
          },
        ];
      },
    );
    if (rows.length === 0) return 0;
    const created = await this.prisma.notification.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return created.count;
  }

  /**
   * Releases of the albums their listeners asked to be told about (MUS-34),
   * on the day or, for an album dated to a month, on the 1st, like games.
   */
  private async scanAlbums(userId?: string): Promise<number> {
    const now = new Date();
    const since = sinceDaysAgo(now, WINDOW_DAYS);
    const today = utcDateKey(now);
    const entries = await this.prisma.musicEntry.findMany({
      where: {
        userId,
        releaseReminderAt: { not: null },
        status: { not: "DROPPED" },
        musicItem: {
          releaseDatePrecision: { in: ["DAY", "MONTH"] },
          releaseDate: { gt: since, lte: now },
        },
        user: {
          enabledDomains: { has: "MUSIC" },
          preferences: {
            OR: [
              { notifyPush: { not: DigestCadence.DISABLED } },
              { notifyEmail: { not: DigestCadence.DISABLED } },
            ],
          },
        },
      },
      include: {
        musicItem: { include: { externalIds: true } },
        user: { select: { locale: true } },
      },
    });
    const rows: Prisma.NotificationCreateManyInput[] = entries.flatMap(
      (entry) => {
        const { musicItem } = entry;
        const day = gameReleaseAlertDay(
          musicItem.releaseDate ? utcDateKey(musicItem.releaseDate) : null,
          musicItem.releaseDatePrecision,
        );
        if (!day || day > today || day < utcDateKey(entry.releaseReminderAt!))
          return [];
        return [
          {
            userId: entry.userId,
            type: NotificationType.NEW_ALBUM,
            title: musicItem.title,
            body: notificationCopy(entry.user.locale).albumRelease(
              musicItem.artists.join(", "),
              musicItem.releaseDatePrecision === "MONTH",
            ),
            url: itemHref("MUSIC", musicItem),
            dedupeKey: `album:${entry.musicItemId}`,
            data: {
              airDate: `${day}T00:00:00.000Z`,
              musicItemId: entry.musicItemId,
            },
          },
        ];
      },
    );
    if (rows.length === 0) return 0;
    const created = await this.prisma.notification.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return created.count;
  }

  /** The ledger rows one user's newly-aired episodes turn into. */
  private episodeNotificationRows(
    userId: string,
    toCreate: NewEpisodeNotification[],
  ): Prisma.NotificationCreateManyInput[] {
    return toCreate.map((n) => ({
      userId,
      type: NotificationType.NEW_EPISODE,
      title: n.mediaTitle,
      body: notificationBody(n),
      url: notificationUrl(n),
      dedupeKey: `episode:${n.episodeId}`,
      data: {
        airDate: n.airDate.toISOString(),
        ...(n.seasonFinale ? { seasonFinale: true } : {}),
      },
    }));
  }

  /**
   * Detect episodes of the user's tracked (non-dropped) shows that aired in the
   * last {@link WINDOW_DAYS} days and create one notification each (idempotent).
   * Returns how many were created.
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

    // Nothing to deliver: episode rows only ever feed the digest, never the
    // in-app bell (see the model comment on Notification).
    if (
      !user ||
      (prefs.notifyPush === DigestCadence.DISABLED &&
        prefs.notifyEmail === DigestCadence.DISABLED)
    ) {
      return 0;
    }

    const gamesCreated =
      (user.enabledDomains.includes("GAMES") &&
      isDomainOffered(this.config, Domain.GAMES)
        ? await this.scanGames(userId)
        : 0) +
      (user.enabledDomains.includes("MUSIC") &&
      isDomainOffered(this.config, Domain.MUSIC)
        ? await this.scanAlbums(userId)
        : 0);

    // Episode alerts belong to the MEDIA domain: a user who disabled it gets
    // none. Filtered here (not by hiding the feed) so other notification types
    // stay available.
    if (
      !user.enabledDomains.includes("MEDIA") ||
      !isDomainOffered(this.config, Domain.MEDIA)
    ) {
      return gamesCreated;
    }

    const moviesCreated = (await this.scanMovies(userId)) + gamesCreated;

    const now = new Date();
    const since = sinceDaysAgo(now, WINDOW_DAYS);

    const episodes = await this.prisma.episode.findMany({
      where: {
        airDate: { gt: since, lte: now },
        season: {
          number: { gt: 0 },
          mediaItem: {
            entries: { some: { userId, status: { not: "DROPPED" } } },
          },
        },
      },
      include: {
        season: {
          include: {
            mediaItem: {
              include: {
                externalIds: true,
                // Unique per (userId, mediaItemId), and guaranteed to exist
                // by the `where` above — this is the user's tracked entry.
                entries: { where: { userId }, select: { createdAt: true } },
              },
            },
          },
        },
      },
    });

    if (episodes.length === 0) return moviesCreated;

    const existing = await this.prisma.notification.findMany({
      where: {
        userId,
        dedupeKey: { in: episodes.map((e) => `episode:${e.id}`) },
      },
      select: { dedupeKey: true },
    });

    const alreadyNotified = new Set(
      // Strip the "episode:" prefix back to the bare episode id the util keys on.
      existing.map((n) => n.dedupeKey!.slice("episode:".length)),
    );

    const toCreate = selectNewEpisodeNotifications(
      episodes.map((e) => ({
        episodeId: e.id,
        // Non-null: guaranteed by the `airDate` filter above.
        airDate: e.airDate!,
        seasonNumber: e.season.number,
        episodeNumber: e.number,
        episodeTitle: e.title,
        seasonFinale: e.episodeType === "finale",
        mediaTitle: e.season.mediaItem.title,
        mediaType: e.season.mediaItem.type as MediaType,
        sourceId: canonicalExternalId(
          e.season.mediaItem,
          e.season.mediaItem.externalIds,
        ),
        trackedSince: e.season.mediaItem.entries[0].createdAt,
      })),
      { since, now, alreadyNotified },
    );

    if (toCreate.length === 0) return moviesCreated;

    await this.prisma.notification.createMany({
      data: this.episodeNotificationRows(userId, toCreate),
      skipDuplicates: true,
    });

    return toCreate.length + moviesCreated;
  }

  /**
   * Creates one in-app notification. Idempotent per `dedupeKey` (a re-follow or
   * a re-scan won't duplicate a row). Used by other domains (e.g. social) to
   * post notifications without knowing the storage shape. Resolves to
   * whether a row was created (`false` when the `dedupeKey` already existed).
   */
  async create(input: CreateNotificationInput): Promise<boolean> {
    const id = await this.createInTransaction(this.prisma, input);

    if (id) {
      this.publishCreated(input.userId, input.type);
      await this.pushIfWanted(input, id);
    }

    return id !== null;
  }

  /**
   * Like {@link create}, but folds into the recipient's unread row with the
   * same `dedupeKey` rather than adding another: `regroup` rewrites it for
   * the new total, and the row moves back to the top. Only the first one
   * pushes. Once read, the row starts a new group instead: left as it was,
   * it would hold the key and keep every later addition silent.
   */
  async createOrGroup(
    input: CreateNotificationInput & { dedupeKey: string },
    regroup: (count: number) => Pick<CreateNotificationInput, "body" | "data">,
  ): Promise<void> {
    // In one transaction, the row locked once it exists: two additions at
    // the same time used to read the same count, or both try to create the
    // row, and one of them went uncounted.
    const { id, push } = await this.prisma.$transaction(async (tx) => {
      const created = await this.createInTransaction(tx, input);
      if (created) return { id: created, push: true };

      const [existing] = await tx.$queryRaw<
        { id: string; data: Prisma.JsonValue; readAt: Date | null }[]
      >`SELECT id, data, "readAt" FROM "Notification"
        WHERE "userId" = ${input.userId} AND "dedupeKey" = ${input.dedupeKey}
        FOR UPDATE`;

      if (existing.readAt) {
        await tx.notification.update({
          where: { id: existing.id },
          data: {
            title: input.title,
            body: input.body ?? null,
            url: input.url ?? null,
            data: toJsonInput(input.data ?? {}),
            createdAt: new Date(),
            readAt: null,
          },
        });
        return { id: existing.id, push: true };
      }

      const previous = jsonObject(existing.data);
      const count =
        (typeof previous.count === "number" ? previous.count : 1) + 1;
      const { body, data } = regroup(count);
      await tx.notification.update({
        where: { id: existing.id },
        data: {
          body: body ?? null,
          data: toJsonInput({ ...(data ?? {}), count }),
          createdAt: new Date(),
        },
      });
      return { id: existing.id, push: false };
    });

    this.publishCreated(input.userId, input.type);
    if (push) await this.pushIfWanted(input, id);
  }

  /** Pushes a new bell entry too, when the recipient chose to for its kind. */
  private async pushIfWanted(
    input: CreateNotificationInput,
    notificationId: string,
  ): Promise<void> {
    if (!isAlertToggleable(input.type, "push")) return;

    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: {
        locale: true,
        suspendedUntil: true,
        preferences: { select: { alertPrefs: true } },
      },
    });

    if (
      !user ||
      isSuspended(user) ||
      !isAlertEnabled(
        readAlertPrefs(user.preferences?.alertPrefs ?? {}),
        input.type,
        "push",
      )
    ) {
      return;
    }

    const copy = notificationCopy(user.locale);
    const image = await this.pushImage(input);

    try {
      await this.push.sendToUser(input.userId, {
        ...image,
        title: pushTitle(input, copy),
        body: pushBody(input, copy),
        url: input.url ?? "/app",
        notificationId,
        group: ALERTS[input.type].group,
        actions: input.pushActions?.(copy) ?? [
          {
            action: NotificationAction.MARK_READ,
            label: copy.pushActions.markRead,
            target: {},
          },
        ],
      });
    } catch (err) {
      // The bell entry is saved: a push service failing mustn't fail the
      // action that caused it.
      this.logger.error(`Push failed for ${input.userId}`, err);
    }
  }

  /** A social notification shows who it's about, otherwise the work it's about. */
  private async pushImage(
    input: CreateNotificationInput,
  ): Promise<Pick<PushPayload, "image" | "imageKind">> {
    const username = (input.data as { actorUsername?: unknown } | undefined)
      ?.actorUsername;

    if (typeof username === "string") {
      const actor = await this.prisma.user.findUnique({
        where: { username },
        select: { id: true, avatarUpdatedAt: true },
      });

      if (actor?.avatarUpdatedAt) {
        return {
          image: avatarPath(actor.id, actor.avatarUpdatedAt),
          imageKind: "person",
        };
      }
    }

    return input.pushPoster
      ? { image: input.pushPoster, imageKind: "work" }
      : {};
  }

  /**
   * Persists a notification alongside the caller's transaction; publish only
   * after commit. Returns its id, or null when its `dedupeKey` was taken.
   */
  async createInTransaction(
    db: PrismaService | Prisma.TransactionClient,
    input: CreateNotificationInput,
  ): Promise<string | null> {
    // skipDuplicates rather than catching the unique violation, which would
    // abort the caller's transaction.
    const [row] = await db.notification.createManyAndReturn({
      data: [
        {
          userId: input.userId,
          type: input.type,
          title: input.title,
          body: input.body ?? null,
          url: input.url ?? null,
          dedupeKey: input.dedupeKey ?? null,
          actorId: input.actorId ?? null,
          data: toJsonInput(input.data ?? {}),
        },
      ],
      skipDuplicates: true,
      select: { id: true },
    });

    return row?.id ?? null;
  }

  publishCreated(userId: string, type: NotificationType): void {
    // Kinds excluded from the bell feed have nothing useful to refetch.
    if (!FEED_EXCLUDED_TYPES.includes(type)) {
      this.events.emitToUser(userId, RealtimeEvent.NOTIFICATION);
    }
  }

  /** Every bell entry still kept, read or not, newest first. */
  async history(
    userId: string,
    { skip, take, limit }: ParsedPage,
    unreadOnly: boolean,
  ): Promise<PagedResult<NotificationResponseDto>> {
    const rows = await this.prisma.notification.findMany({
      where: { ...bellWhere(userId), ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: "desc" },
      skip,
      take: take + 1,
    });
    const page = toPagedResult(rows, limit);
    return { ...page, items: page.items.map(toDto) };
  }

  /** Unseen: arrived since the bell or the notifications page was last opened. */
  async counts(userId: string): Promise<NotificationCountsResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { notificationsSeenAt: true },
    });
    const unreadWhere = { ...bellWhere(userId), readAt: null };
    const seenAt = user?.notificationsSeenAt;
    const [unread, unseen] = await Promise.all([
      this.prisma.notification.count({ where: unreadWhere }),
      seenAt
        ? this.prisma.notification.count({
            where: { ...unreadWhere, createdAt: { gt: seenAt } },
          })
        : null,
    ]);
    return { unread, unseen: unseen ?? unread };
  }

  async markSeen(userId: string): Promise<void> {
    const { unseen } = await this.counts(userId);
    await markNotificationsSeen(this.prisma, userId);
    // An open bell marks seen again on every event: telling the devices
    // when nothing changed would answer itself in a loop.
    if (unseen > 0) this.publishChanged(userId);
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { ...bellWhere(userId), readAt: null },
      data: { readAt: new Date() },
    });
    this.publishChanged(userId);
  }

  markRead(userId: string, id: string): Promise<void> {
    return this.setRead(userId, id, true);
  }

  /**
   * Marks an unread notification read, and says whether this call is the one
   * that did: a push button acts once, while its notification is unread.
   */
  async claimUnread(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (count > 0) this.publishChanged(userId);
    return count > 0;
  }

  markUnread(userId: string, id: string): Promise<void> {
    return this.setRead(userId, id, false);
  }

  private async setRead(
    userId: string,
    id: string,
    read: boolean,
  ): Promise<void> {
    const row = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { readAt: true },
    });

    if (!row) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NotificationNotFound,
      );
    }

    // Reading twice keeps the first date: the 90 days run from it.
    if ((row.readAt !== null) === read) return;

    await this.prisma.notification.update({
      where: { id },
      data: { readAt: read ? new Date() : null },
    });
    this.publishChanged(userId);
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.notification.deleteMany({
      where: { id, userId },
    });

    if (count === 0) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NotificationNotFound,
      );
    }

    this.publishChanged(userId);
  }

  /**
   * A follow request answered, withdrawn or blocked: its row, which the bell
   * never shows, counts as read from now on, so the purge takes it in 90
   * days.
   */
  async settleFollowRequest(
    recipientId: string,
    followerId: string,
  ): Promise<void> {
    await this.prisma.notification.updateMany({
      where: {
        userId: recipientId,
        dedupeKey: `request:${followerId}`,
        readAt: null,
      },
      data: { readAt: new Date() },
    });
  }

  /**
   * Daily: drops what was read over {@link READ_RETENTION_DAYS} days ago,
   * and the release rows the digest is done with. Unread entries stay: the
   * inactive-account purge bounds them.
   */
  @Cron(NOTIFICATIONS_PURGE_CRON, { name: JOB_KEYS.NOTIFICATIONS_PURGE })
  runPurgeJob(): Promise<number | JobSkipped> {
    return this.jobRuns.record(
      JOB_KEYS.NOTIFICATIONS_PURGE,
      () => this.purge(),
      (count) => `${count} notification(s) purged`,
    );
  }

  async purge(now = new Date()): Promise<number> {
    const [read, releases] = await Promise.all([
      this.prisma.notification.deleteMany({
        where: { readAt: { lt: sinceDaysAgo(now, READ_RETENTION_DAYS) } },
      }),
      this.prisma.notification.deleteMany({
        where: {
          type: { in: RELEASE_TYPES },
          createdAt: { lt: sinceDaysAgo(now, RELEASE_RETENTION_DAYS) },
        },
      }),
    ]);
    const count = read.count + releases.count;

    if (count > 0) this.logger.log(`Purged ${count} notifications`);
    return count;
  }

  /** Lets the account's other devices refresh their bell and badge. */
  private publishChanged(userId: string): void {
    this.events.emitToUser(userId, RealtimeEvent.NOTIFICATION);
  }
}

function bellWhere(userId: string): Prisma.NotificationWhereInput {
  return { userId, type: { notIn: FEED_EXCLUDED_TYPES } };
}

/** A comment's bell entry is titled with its author alone: the push says why. */
function pushTitle(
  input: CreateNotificationInput,
  copy: NotificationCopy,
): string {
  switch (input.type) {
    case NotificationType.COMMENT_REPLY:
      return copy.pushTitle.commentReply(input.title);
    case NotificationType.COMMENT_MENTION:
      return copy.pushTitle.commentMention(input.title);
    default:
      return input.title;
  }
}

/** A comment comes without its text when its author tagged it as a spoiler. */
function pushBody(
  input: CreateNotificationInput,
  copy: NotificationCopy,
): string {
  const isComment =
    input.type === NotificationType.COMMENT_REPLY ||
    input.type === NotificationType.COMMENT_MENTION;
  return input.body ?? (isComment ? copy.commentSpoiler : "");
}

function toDto(n: Notification): NotificationResponseDto {
  const data = jsonObject(n.data);
  // NEW_EPISODE stores the real air date to show instead of the scan time.
  const airDate = typeof data.airDate === "string" ? data.airDate : null;
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    url: n.url,
    data,
    timestamp: airDate ?? n.createdAt.toISOString(),
    createdAt: n.createdAt.toISOString(),
    readAt: n.readAt?.toISOString() ?? null,
  };
}
