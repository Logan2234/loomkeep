import { ErrorCode } from "@loomkeep/shared/catalog";
import { NotificationType, type Emote } from "@loomkeep/shared/enums";
import { profilePath } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { notificationCopy } from "../notifications/notification-copy";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { toUserSummaryDto } from "../users/avatar.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import { ActivityService } from "./activity.service";
import { BlockService } from "./block.service";
import type { ActivityReactorResponseDto } from "./dto/activity-reactor-response.dto";
import { ACTIVITY_EMOTES } from "./dto/react-activity.dto";
import { anonymizeAuthor } from "./pseudonym.util";

const EMOTE_GLYPHS: Record<Emote, string> = {
  LIKE: "👍",
  LOVE: "❤️",
  LAUGH: "😂",
  WOW: "😮",
  SAD: "😢",
  DISLIKE: "👎",
};

/** The names a grouped notification spells out before "and N others". */
const NAMED_REACTORS = 2;

/**
 * Reactions to activity events: anyone who may see an event, except its
 * author, leaves one emote on it. Its author hears of each new one, folded
 * into one unread entry per event; changing or taking one back says nothing.
 */
@Injectable()
export class ActivityReactionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly blocks: BlockService,
    private readonly notifications: NotificationService,
  ) {}

  async react(userId: string, eventId: string, emote: Emote): Promise<void> {
    const event = await this.reachableEvent(userId, eventId);
    if (event.userId === userId)
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.SocialCannotReactSelf,
      );

    // Looked up only to tell a first reaction, which notifies, from a
    // change; the write is an upsert so two quick taps don't collide.
    const existing = await this.prisma.activityReaction.findUnique({
      where: { eventId_userId: { eventId, userId } },
      select: { id: true },
    });

    await this.prisma.activityReaction.upsert({
      where: { eventId_userId: { eventId, userId } },
      update: { emote },
      create: { eventId, userId, emote },
    });
    if (!existing) await this.notifyAuthor(event, userId, emote);
  }

  async unreact(userId: string, eventId: string): Promise<void> {
    await this.prisma.activityReaction.deleteMany({
      where: { eventId, userId },
    });
  }

  /** Who reacted, latest first: blocked members left out, Figurants masked. */
  async reactors(
    viewerId: string,
    eventId: string,
  ): Promise<ActivityReactorResponseDto[]> {
    await this.reachableEvent(viewerId, eventId);
    const rows = await this.prisma.activityReaction.findMany({
      where: { eventId },
      orderBy: { createdAt: "desc" },
      select: { emote: true, user: { select: USER_SUMMARY_SELECT } },
    });
    const blocked = await this.blocks.blockedEitherWayIds(
      viewerId,
      rows.map((r) => r.user.id),
    );

    return rows
      .filter((r) => !blocked.has(r.user.id))
      .map((r) => ({
        emote: r.emote as Emote,
        user: anonymizeAuthor(
          toUserSummaryDto(r.user),
          viewerId,
          "ACTIVITY",
          eventId,
        ),
      }));
  }

  // Not found, rather than forbidden, when hidden or blocked: whether the
  // event exists is itself what the viewer may not know.
  private async reachableEvent(viewerId: string, eventId: string) {
    const event = await this.activity.visibleEvent(viewerId, eventId);

    if (
      !event ||
      (event.userId !== viewerId &&
        (await this.blocks.isBlockedEitherWay(viewerId, event.userId)))
    ) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.SocialActivityNotFound,
      );
    }

    return event;
  }

  private async notifyAuthor(
    event: { id: string; userId: string; title: string; type: string },
    reactorId: string,
    emote: Emote,
  ): Promise<void> {
    const [author, rows] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: event.userId },
        select: { username: true, locale: true },
      }),
      this.prisma.activityReaction.findMany({
        where: { eventId: event.id },
        orderBy: { createdAt: "desc" },
        select: { emote: true, user: { select: USER_SUMMARY_SELECT } },
      }),
    ]);
    if (!author) return;

    const reactors = rows.map((r) =>
      anonymizeAuthor(
        toUserSummaryDto(r.user),
        event.userId,
        "ACTIVITY",
        event.id,
      ),
    );
    const latest = reactors.find((r) => r.id === reactorId) ?? reactors[0];
    const emotes: Partial<Record<Emote, number>> = {};

    for (const emote of ACTIVITY_EMOTES) {
      const count = rows.filter((r) => r.emote === emote).length;
      if (count > 0) emotes[emote] = count;
    }

    const copy = notificationCopy(author.locale);

    // Worded from these figures, not from the entry's own `count`: taking a
    // reaction back and leaving it again bumps that count twice.
    const data = {
      actorUsername: latest.username,
      actorDisplayName: latest.displayName,
      reactors: reactors
        .slice(0, NAMED_REACTORS)
        .map((r) => ({ username: r.username, displayName: r.displayName })),
      total: rows.length,
      emotes,
      workTitle: event.title,
      activityType: event.type,
    };

    await this.notifications.createOrGroup(
      {
        userId: event.userId,
        type: NotificationType.ACTIVITY_REACTION,
        title: latest.displayName,
        body: copy.activityReaction.body(EMOTE_GLYPHS[emote], event.title),
        url: profilePath(author.username),
        dedupeKey: `activity-reactions:${event.id}`,
        actorId: reactorId,
        data,
      },
      () => ({
        body: copy.activityReaction.grouped(rows.length, event.title),
        data,
      }),
    );
  }
}
