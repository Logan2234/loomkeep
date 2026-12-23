import { AlertGroup, type AlertChannel } from "@loomkeep/shared/catalog";
import { DigestCadence, NotificationType } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { jsonObject } from "../common/json.util";
import { localParts } from "../common/local-day.util";
import { EntitlementService } from "../entitlements/entitlement.service";
import { forEachIsolated } from "../jobs/for-each-isolated";
import { JOB_KEYS } from "../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../jobs/job-run.service";
import { MailService } from "../mail/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import { preferencesOf } from "../users/preferences.util";
import { notSuspended } from "../users/suspension.util";
import { notificationCopy, type DigestPeriod } from "./notification-copy";
import { PushService } from "./push.service";

interface DigestItem {
  title: string;
  body: string;
  url: string;
  seasonFinale?: boolean;
}

/** Varied so the same user doesn't read the same sentence at every send. */
function pushBody(
  locale: string,
  period: DigestPeriod,
  items: DigestItem[],
  hasReleases: boolean,
) {
  if (hasReleases)
    return notificationCopy(locale).releaseDigestPush(
      period,
      items.map((item) => item.title),
    );
  const finale = items.find((item) => item.seasonFinale);
  if (finale)
    return notificationCopy(locale).seasonFinaleDigestPush(
      period,
      finale.title,
      items.length,
    );
  const variants = notificationCopy(locale).episodeDigestPush(
    period,
    items.map((item) => item.title),
  );
  return variants[Math.floor(Math.random() * variants.length)];
}

/**
 * Delivers the "new episode" digest at each user's local hour, cadenced
 * independently per channel (email/push). Content is whatever `NEW_EPISODE` / `NEW_MOVIE` / `NEW_GAME` / `NEW_ALBUM`
 * ledger rows (created by `ReleaseScanService.scan()`) haven't been
 * digested yet on that channel — no date-window recomputation needed, just
 * `[channel]DigestedAt IS NULL`.
 */
@Injectable()
export class NotificationDigestService {
  private readonly logger = new Logger(NotificationDigestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly mail: MailService,
    private readonly entitlements: EntitlementService,
    private readonly jobRuns: JobRunService,
  ) {}

  /**
   * Hourly: for each user, checks whether it's currently their local digest
   * hour on each channel (18h daily, Monday 9h weekly) and sends if so.
   */
  @Cron(CronExpression.EVERY_HOUR, { name: JOB_KEYS.NOTIFICATIONS_DIGEST })
  async runDigests(): Promise<number | JobSkipped> {
    return this.jobRuns.record(
      JOB_KEYS.NOTIFICATIONS_DIGEST,
      () => this.run(),
      (sent) => (sent > 0 ? `${sent} digest(s) sent` : "Nothing to send"),
    );
  }

  private async run(): Promise<number> {
    const users = await this.prisma.user.findMany({
      where: {
        AND: [
          {
            preferences: {
              OR: [
                { notifyEmail: { not: DigestCadence.DISABLED } },
                { notifyPush: { not: DigestCadence.DISABLED } },
              ],
            },
          },
          notSuspended(),
        ],
      },
      select: {
        id: true,
        email: true,
        locale: true,
        timezone: true,
        preferences: { select: { notifyEmail: true, notifyPush: true } },
      },
    });

    let sent = 0;

    // Each user and each channel fails on its own: a failed email used to
    // skip the same user's push digest too.
    const channels = users.flatMap((user) => {
      const prefs = preferencesOf(user.preferences);
      return [
        { user, channel: "email" as const, cadence: prefs.notifyEmail },
        { user, channel: "push" as const, cadence: prefs.notifyPush },
      ];
    });
    await forEachIsolated(
      channels,
      async ({ user, channel, cadence }) => {
        sent += await this.deliverChannel(user, channel, cadence);
      },
      {
        logger: this.logger,
        label: ({ user, channel }) => `${channel} digest for user ${user.id}`,
      },
    );

    return sent;
  }

  /**
   * `DAILY` requires effective premium — a downgraded/never-premium account
   * is served at `WEEKLY` instead, so their pending items are never silently
   * dropped, just delivered less often (re-checked every run, like the ICS
   * calendar token).
   */
  async resolveEffectiveCadence(
    stored: DigestCadence,
    userId: string,
  ): Promise<DigestCadence> {
    if (stored !== DigestCadence.DAILY) return stored;
    return (await this.entitlements.isEffectivelyPremium(userId))
      ? DigestCadence.DAILY
      : DigestCadence.WEEKLY;
  }

  /** Returns 1 if a digest was sent on this channel, 0 otherwise. */
  private async deliverChannel(
    user: { id: string; email: string; locale: string; timezone: string },
    channel: AlertChannel,
    stored: DigestCadence,
  ): Promise<number> {
    if (stored === DigestCadence.DISABLED) return 0;

    const local = localParts(user.timezone, new Date());
    if (!local) return 0;
    // Outside both slots nothing can be due: skip the premium lookup, which
    // ran for every DAILY account every hour.
    const inSomeSlot =
      local.hour === 18 || (local.weekday === "Mon" && local.hour === 9);
    if (!inSomeSlot) return 0;

    const effective = await this.resolveEffectiveCadence(stored, user.id);

    const due =
      (effective === DigestCadence.DAILY && local.hour === 18) ||
      (effective === DigestCadence.WEEKLY &&
        local.weekday === "Mon" &&
        local.hour === 9);
    if (!due) return 0;

    const pending = await this.prisma.notification.findMany({
      where: {
        userId: user.id,
        type: {
          in: [
            NotificationType.NEW_EPISODE,
            NotificationType.NEW_MOVIE,
            NotificationType.NEW_GAME,
            NotificationType.NEW_ALBUM,
          ],
        },
        ...(channel === "email"
          ? { emailDigestedAt: null }
          : { pushDigestedAt: null }),
      },
      select: {
        id: true,
        title: true,
        body: true,
        url: true,
        dedupeKey: true,
        data: true,
      },
      orderBy: { createdAt: "asc" },
    });
    if (pending.length === 0) return 0;

    // Shows the user muted, dropped or removed are filtered here rather than
    // at scan time: their rows are still marked digested below, so an episode
    // that aired meanwhile never resurfaces once the show is back.
    const muted = await this.suppressedEpisodeIds(user.id, pending);
    const movieIds = pending.flatMap((n) =>
      n.dedupeKey?.startsWith("movie:") ? [n.dedupeKey.slice(6)] : [],
    );
    const activeMovies =
      movieIds.length === 0
        ? []
        : await this.prisma.mediaEntry.findMany({
            where: {
              userId: user.id,
              mediaItemId: { in: movieIds },
              movieReleaseReminderAt: { not: null },
              status: { not: "DROPPED" },
            },
            select: { mediaItemId: true },
          });
    const activeMovieIds = new Set(activeMovies.map((e) => e.mediaItemId));
    const gameIds = pending.flatMap((n) =>
      n.dedupeKey?.startsWith("game:") ? [n.dedupeKey.slice(5)] : [],
    );
    const activeGames =
      gameIds.length === 0
        ? []
        : await this.prisma.gameEntry.findMany({
            where: {
              userId: user.id,
              gameItemId: { in: gameIds },
              releaseReminderAt: { not: null },
              status: { not: "DROPPED" },
            },
            select: { gameItemId: true },
          });
    const activeGameIds = new Set(activeGames.map((e) => e.gameItemId));
    const albumIds = pending.flatMap((n) =>
      n.dedupeKey?.startsWith("album:") ? [n.dedupeKey.slice(6)] : [],
    );
    const activeAlbums =
      albumIds.length === 0
        ? []
        : await this.prisma.musicEntry.findMany({
            where: {
              userId: user.id,
              musicItemId: { in: albumIds },
              releaseReminderAt: { not: null },
              status: { not: "DROPPED" },
            },
            select: { musicItemId: true },
          });
    const activeAlbumIds = new Set(activeAlbums.map((e) => e.musicItemId));
    const deliverable = pending.filter((n) =>
      n.dedupeKey?.startsWith("movie:")
        ? activeMovieIds.has(n.dedupeKey.slice(6))
        : n.dedupeKey?.startsWith("game:")
          ? activeGameIds.has(n.dedupeKey.slice(5))
          : n.dedupeKey?.startsWith("album:")
            ? activeAlbumIds.has(n.dedupeKey.slice(6))
            : !muted.has(episodeIdOf(n.dedupeKey)),
    );

    const now = new Date();
    const markDigested = () =>
      this.prisma.notification.updateMany({
        where: { id: { in: pending.map((n) => n.id) } },
        data:
          channel === "email"
            ? { emailDigestedAt: now }
            : { pushDigestedAt: now },
      });

    if (deliverable.length === 0) {
      await markDigested();
      return 0;
    }

    const items: DigestItem[] = deliverable.map((n) => ({
      title: n.title,
      body: n.body ?? "",
      url: n.url ?? "/app/calendar",
      seasonFinale: jsonObject(n.data).seasonFinale === true,
    }));
    const period: DigestPeriod =
      effective === DigestCadence.DAILY ? "daily" : "weekly";

    if (channel === "email") {
      await this.mail.send(
        "episodeDigest",
        { email: user.email, locale: user.locale },
        items,
        period,
      );
    } else {
      const outcomes = await this.push.sendToUserDetailed(user.id, {
        title: "Loomkeep",
        body: pushBody(
          user.locale,
          period,
          items,
          deliverable.some(
            (n) =>
              n.dedupeKey?.startsWith("movie:") ||
              n.dedupeKey?.startsWith("game:") ||
              n.dedupeKey?.startsWith("album:"),
          ),
        ),
        url: items.length === 1 ? items[0].url : "/app/calendar",
        group: AlertGroup.RELEASES,
      });
      // Every device failed (push service down): keep the rows for the next
      // digest instead of marking episodes nobody was told about as sent. No
      // device at all is another matter: nothing will ever take them.
      if (outcomes.length > 0 && !outcomes.some((o) => o.ok)) return 0;
    }

    await markDigested();

    return 1;
  }

  /**
   * Episode ids, among these rows, the user mustn't be told about: shows they
   * muted episode alerts for, dropped, or no longer have in their library.
   */
  private async suppressedEpisodeIds(
    userId: string,
    rows: { dedupeKey: string | null }[],
  ): Promise<Set<string | null>> {
    const episodes = await this.prisma.episode.findMany({
      where: {
        id: {
          in: rows
            .map((n) => episodeIdOf(n.dedupeKey))
            .filter((id): id is string => id !== null),
        },
        season: {
          mediaItem: {
            OR: [
              {
                entries: {
                  some: {
                    userId,
                    OR: [{ episodeAlertsMuted: true }, { status: "DROPPED" }],
                  },
                },
              },
              { entries: { none: { userId } } },
            ],
          },
        },
      },
      select: { id: true },
    });
    return new Set(episodes.map((e) => e.id));
  }
}

/** `episode:<id>` (see `NotificationService`) back to the bare episode id. */
function episodeIdOf(dedupeKey: string | null): string | null {
  return dedupeKey?.startsWith("episode:")
    ? dedupeKey.slice("episode:".length)
    : null;
}
