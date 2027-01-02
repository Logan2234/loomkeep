import { AlertGroup, isAlertEnabled } from "@loomkeep/shared/catalog";
import {
  DORMANT_AFTER_DAYS,
  FORGOTTEN_AFTER_DAYS,
} from "@loomkeep/shared/contracts";
import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { DAY_MS } from "../common/date.util";
import { CANONICAL_EXTERNAL_ID_SELECT } from "../common/external-id.util";
import { localDay, localParts } from "../common/local-day.util";
import { forEachIsolated } from "../jobs/for-each-isolated";
import { JOB_KEYS } from "../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../jobs/job-run.service";
import { MailService } from "../mail/mail.service";
import type { PausedReminderItem } from "../mail/mail.types";
import {
  LOCALIZED_TITLE_SELECT,
  localizedTitle,
} from "../media/media-title.queries";
import { announcedEpisodes, entryStatus } from "../media/status.util";
import { PrismaService } from "../prisma/prisma.service";
import { notSuspended } from "../users/suspension.util";
import { itemHref } from "../work/item-href.util";
import { readAlertPrefs } from "./alert-prefs.util";
import { notificationCopy } from "./notification-copy";
import { PushService } from "./push.service";

const QUARTER_HOUR_MS = 15 * 60 * 1000;
const MAX_ITEMS = 3;

interface PausedWork extends PausedReminderItem {
  /** How far along, 0 to 1: the works nearest their end come first. */
  progress: number;
}

/**
 * Whether it's the first Monday of the month, 9h, where the account lives:
 * a fixed date to compute rather than a "last sent" to store.
 */
export function isPausedReminderDue(timezone: string, now: Date): boolean {
  const parts = localParts(timezone, now);
  const day = localDay(timezone, now);
  if (!parts || !day) return false;
  return (
    parts.weekday === "Mon" && parts.hour === 9 && Number(day.slice(8)) <= 7
  );
}

/**
 * Whether some UTC offset in use (-12h to +14h, by quarter hours) is in
 * {@link isPausedReminderDue}'s slot at `now`. Outside, no account can be
 * due, which spares the hourly job its scan of every account's preferences
 * on all but a day or two a month. Offsets rather than zone names, so an
 * account whose zone is an alias isn't left out.
 */
function isPausedReminderDueAnywhere(now: Date): boolean {
  for (let quarter = -12 * 4; quarter <= 14 * 4; quarter++) {
    const local = new Date(now.getTime() + quarter * QUARTER_HOUR_MS);

    if (
      local.getUTCDay() === 1 &&
      local.getUTCHours() === 9 &&
      local.getUTCDate() <= 7
    ) {
      return true;
    }
  }

  return false;
}

/**
 * The opt-in monthly `PAUSED_REMINDER`: series, books and games left alone
 * for DORMANT_AFTER_DAYS to FORGOTTEN_AFTER_DAYS, paused by hand or not, nearest
 * their end first. Past six months, a nudge reads as a reproach.
 */
@Injectable()
export class PausedReminderService {
  private readonly logger = new Logger(PausedReminderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly push: PushService,
    private readonly jobRuns: JobRunService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR, { name: JOB_KEYS.PAUSED_REMINDER })
  async runReminders(): Promise<number | JobSkipped> {
    return this.jobRuns.record(
      JOB_KEYS.PAUSED_REMINDER,
      () => this.run(new Date()),
      (sent) => (sent === 0 ? "Nothing to send" : `${sent} reminder(s) sent`),
    );
  }

  async run(now: Date): Promise<number> {
    if (!isPausedReminderDueAnywhere(now)) return 0;

    const optedIn = await this.prisma.user.findMany({
      where: {
        preferences: {
          OR: [
            {
              alertPrefs: { path: ["PAUSED_REMINDER", "email"], equals: true },
            },
            {
              alertPrefs: { path: ["PAUSED_REMINDER", "push"], equals: true },
            },
          ],
        },
        ...notSuspended(now),
      },
      select: {
        id: true,
        email: true,
        locale: true,
        timezone: true,
        preferences: { select: { alertPrefs: true } },
      },
    });

    // Each account and each channel fails on its own: the reminder is monthly,
    // so one SMTP or push error used to cost every later account its month.
    const due = optedIn.filter((user) =>
      isPausedReminderDue(user.timezone, now),
    );
    const { succeeded } = await forEachIsolated(
      due,
      async (user) => {
        const works = await this.pausedWorks(user.id, now, user.locale);
        if (works.length === 0) return false;

        const prefs = readAlertPrefs(user.preferences?.alertPrefs ?? {});
        const items = works.slice(0, MAX_ITEMS);

        if (isAlertEnabled(prefs, "PAUSED_REMINDER", "email")) {
          await this.mail
            .send(
              "pausedReminder",
              { email: user.email, locale: user.locale },
              items,
            )
            .catch((err: unknown) =>
              this.logger.error(
                `Paused reminder email failed for ${user.id}`,
                err,
              ),
            );
        }

        if (isAlertEnabled(prefs, "PAUSED_REMINDER", "push")) {
          await this.push.sendToUser(user.id, {
            title: "Loomkeep",
            body: notificationCopy(user.locale).pausedReminderPush(
              items[0].title,
              items[0].releasedSince,
              works.length - 1,
            ),
            url: items[0].url,
            group: AlertGroup.RELEASES,
          });
        }

        return true;
      },
      {
        logger: this.logger,
        label: (user) => `Paused reminder for ${user.id}`,
      },
    );

    return succeeded;
  }

  /** Every paused work, nearest its end first; only the first ones get their aired episodes counted. */
  async pausedWorks(
    userId: string,
    now: Date,
    locale: string,
  ): Promise<PausedWork[]> {
    const pausedBefore = new Date(now.getTime() - DORMANT_AFTER_DAYS * DAY_MS);
    const forgottenBefore = new Date(
      now.getTime() - FORGOTTEN_AFTER_DAYS * DAY_MS,
    );
    const pausedSessions = {
      some: { occurredAt: { gte: forgottenBefore, lt: pausedBefore } },
      none: { occurredAt: { gte: pausedBefore } },
    };
    const lastSession = {
      select: { occurredAt: true },
      orderBy: { occurredAt: "desc" as const },
      take: 1,
    };

    const [started, books, games] = await Promise.all([
      this.prisma.mediaEntry.findMany({
        where: {
          userId,
          status: { not: "DROPPED" },
          watchedEpisodes: { gt: 0 },
          mediaItem: { type: { in: ["SERIES", "ANIME"] } },
          lastWatchedAt: { gt: forgottenBefore, lt: pausedBefore },
        },
        select: {
          mediaItemId: true,
          status: true,
          watchedEpisodes: true,
          rewatchStartedAt: true,
          lastWatchedAt: true,
          mediaItem: {
            select: {
              id: true,
              ...LOCALIZED_TITLE_SELECT,
              coverUrl: true,
              type: true,
              status: true,
              episodeCount: true,
              ...CANONICAL_EXTERNAL_ID_SELECT,
            },
          },
        },
      }),
      this.prisma.bookEntry.findMany({
        where: {
          userId,
          status: { in: ["READING", "PAUSED"] },
          sessions: pausedSessions,
        },
        select: {
          currentPage: true,
          sessions: lastSession,
          bookItem: {
            select: {
              title: true,
              coverUrl: true,
              pageCount: true,
              ...CANONICAL_EXTERNAL_ID_SELECT,
            },
          },
        },
      }),
      this.prisma.gameEntry.findMany({
        where: {
          userId,
          status: { in: ["PLAYING", "PAUSED"] },
          sessions: pausedSessions,
        },
        select: {
          playtimeMinutes: true,
          sessions: lastSession,
          gameItem: {
            select: {
              title: true,
              coverUrl: true,
              timeToBeatNormallyMin: true,
              ...CANONICAL_EXTERNAL_ID_SELECT,
            },
          },
        },
      }),
    ]);

    // In progress the way the library derives it: the stored status says
    // nothing about what was watched.
    const announced = await announcedEpisodes(
      this.prisma,
      userId,
      started.map((entry) => entry.mediaItemId),
      now,
    );
    const series = started.filter(
      (entry) => entryStatus(entry, announced) === "WATCHING",
    );

    const daysSince = (date: Date) =>
      Math.floor((now.getTime() - date.getTime()) / DAY_MS);
    const ratio = (done: number, total: number | null) =>
      total ? Math.min(1, done / total) : 0;

    const works: (PausedWork & { mediaItemId?: string; since: Date })[] = [
      ...series.map((entry) => ({
        title: localizedTitle(entry.mediaItem, locale),
        url: itemHref("MEDIA", entry.mediaItem),
        coverUrl: entry.mediaItem.coverUrl,
        episodesLeft: Math.max(
          0,
          entry.mediaItem.episodeCount - entry.watchedEpisodes,
        ),
        pagesLeft: null,
        pausedDays: daysSince(entry.lastWatchedAt!),
        releasedSince: 0,
        progress: ratio(entry.watchedEpisodes, entry.mediaItem.episodeCount),
        mediaItemId: entry.mediaItemId,
        since: entry.lastWatchedAt!,
      })),
      ...books.map((entry) => ({
        title: entry.bookItem.title,
        url: itemHref("BOOKS", entry.bookItem),
        coverUrl: entry.bookItem.coverUrl,
        episodesLeft: null,
        pagesLeft: entry.bookItem.pageCount
          ? Math.max(0, entry.bookItem.pageCount - entry.currentPage)
          : null,
        pausedDays: daysSince(entry.sessions[0].occurredAt),
        releasedSince: 0,
        progress: ratio(entry.currentPage, entry.bookItem.pageCount),
        since: entry.sessions[0].occurredAt,
      })),
      ...games.map((entry) => ({
        title: entry.gameItem.title,
        url: itemHref("GAMES", entry.gameItem),
        coverUrl: entry.gameItem.coverUrl,
        episodesLeft: null,
        pagesLeft: null,
        pausedDays: daysSince(entry.sessions[0].occurredAt),
        releasedSince: 0,
        progress: ratio(
          entry.playtimeMinutes,
          entry.gameItem.timeToBeatNormallyMin,
        ),
        since: entry.sessions[0].occurredAt,
      })),
    ].sort((a, b) => b.progress - a.progress || a.pausedDays - b.pausedDays);

    await Promise.all(
      works.slice(0, MAX_ITEMS).map(async (work) => {
        if (!work.mediaItemId) return;
        work.releasedSince = await this.prisma.episode.count({
          where: {
            season: { mediaItemId: work.mediaItemId, number: { gt: 0 } },
            airDate: { gt: work.since, lte: now },
          },
        });
      }),
    );

    return works;
  }
}
