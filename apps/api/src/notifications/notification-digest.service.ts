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
import type { DigestMailItem } from "../mail/mail.types";
import { podcastCoverUrl } from "../podcasts/podcast-cover.util";
import { PrismaService } from "../prisma/prisma.service";
import { preferencesOf } from "../users/preferences.util";
import { notSuspended } from "../users/suspension.util";
import { notificationCopy, type DigestPeriod } from "./notification-copy";
import { PushService } from "./push.service";
import {
  parseReleaseKey,
  releaseKey,
  type ReleaseKind,
} from "./release-dedupe-key.util";

type ReleasedWork = Pick<DigestMailItem, "coverUrl" | "episode">;

/** Varied so the same user doesn't read the same sentence at every send. */
function pushBody(
  locale: string,
  period: DigestPeriod,
  items: DigestMailItem[],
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
 * independently per channel (email/push). Content is whatever `NEW_EPISODE` / `NEW_MOVIE` / `NEW_GAME` / `NEW_ALBUM` / `NEW_PODCAST_EPISODE`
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
            NotificationType.NEW_PODCAST_EPISODE,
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

    const releases = new Map(
      pending.map((n) => [n.id, parseReleaseKey(n.dedupeKey)]),
    );
    const idsOf = (kind: ReleaseKind) =>
      [...releases.values()].flatMap((r) => (r?.kind === kind ? [r.id] : []));

    // Shows the user muted, dropped or removed are filtered here rather than
    // at scan time: their rows are still marked digested below, so an episode
    // that aired meanwhile never resurfaces once the show is back.
    const muted = await this.suppressedEpisodeIds(user.id, idsOf("episode"));
    const movieIds = idsOf("movie");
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
    const gameIds = idsOf("game");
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
    const albumIds = idsOf("album");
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
    const awaitedPodcastEpisodes = await this.awaitedPodcastEpisodeIds(
      user.id,
      idsOf("podcast"),
    );
    const deliverable = pending.filter((n) => {
      const release = releases.get(n.id);

      switch (release?.kind) {
        case "movie":
          return activeMovieIds.has(release.id);
        case "game":
          return activeGameIds.has(release.id);
        case "album":
          return activeAlbumIds.has(release.id);
        case "podcast":
          return awaitedPodcastEpisodes.has(release.id);
        case "episode":
          return !muted.has(release.id);
        default:
          return true;
      }
    });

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

    const works =
      channel === "email"
        ? await this.releasedWorks([...releases.values()])
        : new Map<string, ReleasedWork>();
    const items: DigestMailItem[] = foldPodcastEpisodes(
      deliverable,
      notificationCopy(user.locale).podcastEpisodes,
    ).map((n) => ({
      title: n.title,
      body: n.body ?? "",
      url: n.url ?? "/app/calendar",
      seasonFinale: jsonObject(n.data).seasonFinale === true,
      ...works.get(n.dedupeKey ?? ""),
    }));
    const onlyPodcasts = deliverable.every(
      (n) => releases.get(n.id)?.kind === "podcast",
    );
    const period: DigestPeriod =
      effective === DigestCadence.DAILY ? "daily" : "weekly";

    if (channel === "email") {
      await this.mail.send(
        "episodeDigest",
        { email: user.email, locale: user.locale, timezone: user.timezone },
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
            (n) => (releases.get(n.id)?.kind ?? "episode") !== "episode",
          ),
        ),
        url:
          items.length === 1
            ? items[0].url
            : // The calendar holds no podcast episode.
              onlyPodcasts
              ? "/app/podcasts"
              : "/app/calendar",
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

  /** What an email shows of these releases, by `releaseKey`: cover, episode. */
  private async releasedWorks(
    releases: ReturnType<typeof parseReleaseKey>[],
  ): Promise<Map<string, ReleasedWork>> {
    const idsOf = (kind: ReleaseKind) => ({
      id: { in: releases.flatMap((r) => (r?.kind === kind ? [r.id] : [])) },
    });
    const cover = { id: true, coverUrl: true } as const;
    const [episodes, movies, games, albums, podcasts] = await Promise.all([
      this.prisma.episode.findMany({
        where: idsOf("episode"),
        select: {
          id: true,
          number: true,
          title: true,
          season: {
            select: {
              number: true,
              mediaItem: { select: { coverUrl: true } },
            },
          },
        },
      }),
      this.prisma.mediaItem.findMany({ where: idsOf("movie"), select: cover }),
      this.prisma.gameItem.findMany({ where: idsOf("game"), select: cover }),
      this.prisma.musicItem.findMany({ where: idsOf("album"), select: cover }),
      this.prisma.podcastEpisode.findMany({
        where: idsOf("podcast"),
        select: { id: true, podcastItem: { select: { coverUrl: true } } },
      }),
    ]);
    const covers = (kind: ReleaseKind, items: typeof movies) =>
      items.map(
        ({ id, coverUrl }) => [releaseKey(kind, id), { coverUrl }] as const,
      );

    return new Map<string, ReleasedWork>([
      ...episodes.map(
        ({ id, number, title, season }) =>
          [
            releaseKey("episode", id),
            {
              coverUrl: season.mediaItem.coverUrl,
              episode: { season: season.number, number, title },
            },
          ] as const,
      ),
      ...covers("movie", movies),
      ...covers("game", games),
      ...covers("album", albums),
      ...covers(
        "podcast",
        podcasts.map(({ id, podcastItem }) => ({
          id,
          coverUrl: podcastCoverUrl(podcastItem.coverUrl),
        })),
      ),
    ]);
  }

  /**
   * Among these podcast episodes, the ones still worth telling: the show's
   * bell is on, it wasn't dropped, and the episode not heard meanwhile.
   */
  private async awaitedPodcastEpisodeIds(
    userId: string,
    episodeIds: string[],
  ): Promise<Set<string>> {
    if (episodeIds.length === 0) return new Set();
    const episodes = await this.prisma.podcastEpisode.findMany({
      where: {
        id: { in: episodeIds },
        listens: { none: { userId } },
        podcastItem: {
          entries: {
            some: {
              userId,
              episodeAlertsAt: { not: null },
              status: { not: "DROPPED" },
            },
          },
        },
      },
      select: { id: true },
    });
    return new Set(episodes.map((e) => e.id));
  }

  /**
   * Among these episodes, the ones the user mustn't be told about: shows they
   * muted episode alerts for, dropped, or no longer have in their library.
   */
  private async suppressedEpisodeIds(
    userId: string,
    episodeIds: string[],
  ): Promise<Set<string>> {
    const episodes = await this.prisma.episode.findMany({
      where: {
        id: { in: episodeIds },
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

/**
 * One line per podcast, however many episodes came out: a daily show would
 * fill the summary on its own. Other releases keep theirs.
 */
export function foldPodcastEpisodes<
  T extends { body: string | null; data: unknown },
>(rows: T[], episodes: (count: number) => string): T[] {
  const folded = new Map<unknown, { row: T; count: number }>();

  for (const row of rows) {
    const show = jsonObject(row.data).podcastItemId ?? row;
    const seen = folded.get(show);
    if (seen) seen.count++;
    else folded.set(show, { row, count: 1 });
  }

  return [...folded.values()].map(({ row, count }) =>
    count === 1 ? row : { ...row, body: episodes(count) },
  );
}
