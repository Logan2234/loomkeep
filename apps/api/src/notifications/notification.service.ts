import {
  ALERTS,
  ErrorCode,
  isAlertEnabled,
  isAlertToggleable,
} from "@loomkeep/shared/catalog";
import { type PagedResult, RealtimeEvent } from "@loomkeep/shared/contracts";
import { NotificationType } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { type Notification, Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import { sinceDaysAgo } from "../common/date.util";
import { jsonObject, toJsonInput } from "../common/json.util";
import { type ParsedPage, toPagedResult } from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { JOB_KEYS } from "../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../jobs/job-run.service";
import { PrismaService } from "../prisma/prisma.service";
import { isSuspended } from "../users/suspension.util";
import { markNotificationsSeen } from "../users/user.writer";
import { readAlertPrefs } from "./alert-prefs.util";
import type { NotificationCountsResponseDto } from "./dto/notification-counts-response.dto";
import type { NotificationResponseDto } from "./dto/notification-response.dto";
import { NotificationAction, type PushAction } from "./notification-action";
import { type NotificationCopy, notificationCopy } from "./notification-copy";
import { avatarPath } from "./push-image";
import type { PushPayload } from "./push.service";
import { PushService } from "./push.service";

/** Rows that only feed the push/email digest. */
const RELEASE_TYPES: NotificationType[] = [
  NotificationType.NEW_EPISODE,
  NotificationType.NEW_MOVIE,
  NotificationType.NEW_GAME,
  NotificationType.NEW_ALBUM,
  NotificationType.NEW_PODCAST_EPISODE,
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

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobRuns: JobRunService,
    private readonly events: EventsGateway,
    private readonly push: PushService,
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
