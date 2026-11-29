import { ErrorCode } from "@loomkeep/shared/catalog";
import { type PagedResult, RealtimeEvent } from "@loomkeep/shared/contracts";
import { NotificationType, ProfileAccess } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { type ParsedPage, toPagedResult } from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { AchievementService } from "../gamification/achievements/achievement.service";

import type { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import { ACHIEVEMENT_KEYS_ON_FOLLOW_ACCEPTED } from "../gamification/achievements/triggers";
import {
  NotificationAction,
  type PushAction,
} from "../notifications/notification-action";
import type { NotificationCopy } from "../notifications/notification-copy";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { toUserSummaryDto } from "../users/avatar.util";
import { isSuspended } from "../users/suspension.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import { BlockService } from "./block.service";
import type { ConnectionResponseDto } from "./dto/connection-response.dto";
import type { FollowRequestResponseDto } from "./dto/follow-request-response.dto";
import type { RelationshipResponseDto } from "./dto/relationship-response.dto";
import { VisibilityService } from "./visibility.service";
import { computeIsFriend } from "./visibility.util";

@Injectable()
export class FollowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
    private readonly notifications: NotificationService,
    private readonly achievements: AchievementService,
    private readonly blocks: BlockService,
    private readonly events: EventsGateway,
  ) {}

  /**
   * Resolves a target by username for a viewer, or throws 404. A GHOST target,
   * or one that blocked the viewer, is reported as not-found (it must stay
   * invisible). Self is allowed (the caller decides what to do with it).
   */
  private async resolveTarget(viewerId: string, username: string) {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, profileAccess: true, suspendedUntil: true },
    });
    if (!target || isSuspended(target))
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    if (target.id !== viewerId) {
      if (target.profileAccess === ProfileAccess.GHOST) {
        throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
      }

      const blocked = await this.blocks.isBlocked(target.id, viewerId);
      if (blocked)
        throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    }

    return target;
  }

  /** Follows a user: immediate on a PUBLIC profile, a request on a PRIVATE one. */
  async follow(
    viewerId: string,
    username: string,
  ): Promise<RelationshipResponseDto> {
    const target = await this.resolveTarget(viewerId, username);

    if (target.id === viewerId) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.SocialCannotFollowSelf,
        undefined,
        "Cannot follow yourself",
      );
    }

    const viewer = await this.prisma.user.findUnique({
      where: { id: viewerId },
      select: { profileAccess: true },
    });

    if (
      viewer?.profileAccess === ProfileAccess.GHOST &&
      target.profileAccess !== ProfileAccess.PUBLIC
    ) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.SocialGhostPublicOnly,
        undefined,
        "A Figurant can only follow public profiles",
      );
    }

    // If the viewer blocked the target, they must unblock first.
    const blocking = await this.blocks.isBlocked(viewerId, target.id);
    if (blocking)
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.SocialUnblockFirst,
        undefined,
        "Unblock this user first",
      );

    const status =
      target.profileAccess === ProfileAccess.PUBLIC ? "ACCEPTED" : "PENDING";

    const follow = await this.prisma.follow.upsert({
      where: {
        followerId_followeeId: { followerId: viewerId, followeeId: target.id },
      },
      // Never silently downgrade an accepted follow back to pending.
      update: {},
      create: { followerId: viewerId, followeeId: target.id, status },
      select: { id: true, status: true },
    });

    // Notify the target — a new accepted follow, or a pending request to review.
    // Deduped per actor so a re-follow doesn't repost. (In-app only for now.)
    if (follow.status === "ACCEPTED") {
      const followsBack = await this.prisma.follow.findUnique({
        where: {
          followerId_followeeId: {
            followerId: target.id,
            followeeId: viewerId,
          },
        },
        select: { id: true },
      });
      await this.notifyActor(target.id, viewerId, {
        type: NotificationType.FOLLOW,
        body: (copy) => copy.follow.followed,
        dedupeKey: `follow:${viewerId}`,
        urlToActor: true,
        pushActions: followsBack
          ? undefined
          : (copy, actor) => [
              {
                action: NotificationAction.FOLLOW_BACK,
                label: copy.pushActions.followBack,
                target: { username: actor.username },
              },
            ],
      });
      // has_friends/one_sided depend on the follower's own following/follower
      // sets; followers_* depend on the followee's follower count — both
      // sides may unlock something from the same accepted follow.
      await this.achievements.evaluate(
        viewerId,
        ACHIEVEMENT_KEYS_ON_FOLLOW_ACCEPTED,
      );
      await this.achievements.evaluate(
        target.id,
        ACHIEVEMENT_KEYS_ON_FOLLOW_ACCEPTED,
      );
    } else {
      await this.notifyActor(target.id, viewerId, {
        type: NotificationType.FOLLOW_REQUEST,
        body: (copy) => copy.follow.requested,
        dedupeKey: `request:${viewerId}`,
        pushActions: (copy) => [
          {
            action: NotificationAction.FOLLOW_ACCEPT,
            label: copy.pushActions.accept,
            target: { followId: follow.id },
          },
          {
            action: NotificationAction.FOLLOW_REJECT,
            label: copy.pushActions.reject,
            target: { followId: follow.id },
          },
        ],
      });
      // FOLLOW_REQUEST is excluded from the bell feed (NotificationService's
      // own FEED_EXCLUDED_TYPES), so it never triggers that live push either
      // — the pending-requests panel needs its own signal.
      this.events.emitToUser(target.id, RealtimeEvent.FOLLOW_REQUEST_CHANGED);
    }

    return this.relationship(viewerId, username);
  }

  /**
   * A sign-up through a member's personal link: the member and the newcomer
   * follow each other at once, both ways accepted whatever their privacy.
   * The link stands for the member's consent, the sign-up for the
   * newcomer's. No follow notification: the member is told of the sign-up.
   */
  async followEachOther(inviterId: string, inviteeId: string): Promise<void> {
    await this.prisma.follow.createMany({
      data: [
        { followerId: inviterId, followeeId: inviteeId, status: "ACCEPTED" },
        { followerId: inviteeId, followeeId: inviterId, status: "ACCEPTED" },
      ],
      skipDuplicates: true,
    });
    await this.achievements.evaluate(
      inviterId,
      ACHIEVEMENT_KEYS_ON_FOLLOW_ACCEPTED,
    );
    await this.achievements.evaluate(
      inviteeId,
      ACHIEVEMENT_KEYS_ON_FOLLOW_ACCEPTED,
    );
  }

  /** Unfollows (or cancels a pending request). Idempotent. */
  async unfollow(
    viewerId: string,
    username: string,
  ): Promise<RelationshipResponseDto> {
    const target = await this.resolveTarget(viewerId, username);
    const existing = await this.prisma.follow.findUnique({
      where: {
        followerId_followeeId: { followerId: viewerId, followeeId: target.id },
      },
      select: { status: true },
    });
    await this.prisma.follow.deleteMany({
      where: { followerId: viewerId, followeeId: target.id },
    });

    // A cancelled request should disappear from the target's pending list
    // live, the same way a new one appears.
    if (existing?.status === "PENDING") {
      await this.notifications.settleFollowRequest(target.id, viewerId);
      this.events.emitToUser(target.id, RealtimeEvent.FOLLOW_REQUEST_CHANGED);
    }

    return this.relationship(viewerId, username);
  }

  async acceptRequest(userId: string, followId: string): Promise<void> {
    const follow = await this.prisma.follow.findUnique({
      where: { id: followId },
    });

    if (
      !follow ||
      follow.followeeId !== userId ||
      follow.status !== "PENDING"
    ) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.SocialFollowRequestNotFound,
      );
    }

    await this.prisma.follow.update({
      where: { id: followId },
      data: { status: "ACCEPTED" },
    });
    await this.notifications.settleFollowRequest(userId, follow.followerId);

    // Tell the requester their request was approved (they can now see us).
    await this.notifyActor(follow.followerId, userId, {
      type: NotificationType.FOLLOW_ACCEPTED,
      body: (copy) => copy.follow.accepted,
      dedupeKey: `accept:${userId}`,
      urlToActor: true,
    });

    await this.achievements.evaluate(
      follow.followerId,
      ACHIEVEMENT_KEYS_ON_FOLLOW_ACCEPTED,
    );
    await this.achievements.evaluate(
      userId,
      ACHIEVEMENT_KEYS_ON_FOLLOW_ACCEPTED,
    );
  }

  /**
   * Posts a social notification to `recipientId` about `actorId`. The actor's
   * identity is embedded in the payload so the feed can render their avatar and
   * (optionally) link to their profile.
   */
  private async notifyActor(
    recipientId: string,
    actorId: string,
    opts: {
      type: NotificationType;
      /** Built from the recipient's own copy bundle — the text is persisted. */
      body: (copy: NotificationCopy) => string;
      dedupeKey: string;
      /** Link to the actor's profile, or a fixed url, or neither. */
      urlToActor?: boolean;
      url?: string;
      pushActions?: (
        copy: NotificationCopy,
        actor: { username: string },
      ) => PushAction[];
    },
  ): Promise<void> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { username: true, displayName: true },
    });
    if (!actor) return;

    const copy = await this.notifications.copyFor(recipientId);

    await this.notifications.create({
      userId: recipientId,
      type: opts.type,
      title: actor.displayName,
      body: opts.body(copy),
      url: opts.urlToActor ? `/app/u/${actor.username}` : (opts.url ?? null),
      dedupeKey: opts.dedupeKey,
      data: {
        actorUsername: actor.username,
        actorDisplayName: actor.displayName,
      },
      pushActions:
        opts.pushActions && ((copy) => opts.pushActions!(copy, actor)),
    });
  }

  async rejectRequest(userId: string, followId: string): Promise<void> {
    const request = await this.prisma.follow.findFirst({
      where: { id: followId, followeeId: userId, status: "PENDING" },
      select: { followerId: true },
    });
    if (!request)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.SocialFollowRequestNotFound,
      );

    await this.prisma.follow.delete({ where: { id: followId } });
    await this.notifications.settleFollowRequest(userId, request.followerId);
  }

  /**
   * Blocks a user: removes any follow edges both ways, then records the block.
   * Also ends any editing of each other's lists — only friends can edit a
   * list, and a block ends the friendship.
   */
  async block(
    viewerId: string,
    username: string,
  ): Promise<RelationshipResponseDto> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!target)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    if (target.id === viewerId) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.SocialCannotBlockSelf,
        undefined,
        "Cannot block yourself",
      );
    }

    const memberships = await this.prisma.listMember.findMany({
      where: {
        OR: [
          { userId: target.id, list: { userId: viewerId } },
          { userId: viewerId, list: { userId: target.id } },
        ],
      },
      select: { id: true, listId: true, userId: true },
    });

    await this.prisma.$transaction([
      this.prisma.follow.deleteMany({
        where: {
          OR: [
            { followerId: viewerId, followeeId: target.id },
            { followerId: target.id, followeeId: viewerId },
          ],
        },
      }),
      this.prisma.block.upsert({
        where: {
          blockerId_blockedId: { blockerId: viewerId, blockedId: target.id },
        },
        update: {},
        create: { blockerId: viewerId, blockedId: target.id },
      }),
      this.prisma.listMember.deleteMany({
        where: { id: { in: memberships.map((m) => m.id) } },
      }),
      this.prisma.listNotificationMute.deleteMany({
        where: {
          OR: memberships.map((m) => ({ listId: m.listId, userId: m.userId })),
        },
      }),
    ]);

    for (const membership of memberships) {
      this.events.emitToList(membership.listId, "list-updated");
      await this.events.evictFromList(membership.listId, membership.userId);
    }

    await this.notifications.settleFollowRequest(viewerId, target.id);
    await this.notifications.settleFollowRequest(target.id, viewerId);

    return this.relationship(viewerId, username);
  }

  async unblock(
    viewerId: string,
    username: string,
  ): Promise<RelationshipResponseDto> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!target)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    await this.prisma.block.deleteMany({
      where: { blockerId: viewerId, blockedId: target.id },
    });
    return this.relationship(viewerId, username);
  }

  async relationship(
    viewerId: string,
    username: string,
  ): Promise<RelationshipResponseDto> {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, profileAccess: true },
    });
    if (!target)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    const relation = await this.visibility.getRelation(viewerId, target);
    return this.visibility.toRelationshipDto(relation);
  }

  async listRequests(userId: string): Promise<FollowRequestResponseDto[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followeeId: userId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        follower: { select: USER_SUMMARY_SELECT },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      user: toUserSummaryDto(r.follower),
    }));
  }

  /** Accounts this user chose to block, with the action needed to reverse it. */
  async listBlocked(
    userId: string,
    page: ParsedPage,
  ): Promise<PagedResult<UserSummaryResponseDto>> {
    const { skip, take, limit } = page;
    const rows = await this.prisma.block.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: "desc" },
      skip,
      take: take + 1,
      select: { blocked: { select: USER_SUMMARY_SELECT } },
    });
    const { items: pageRows, hasMore } = toPagedResult(rows, limit);

    return {
      hasMore,
      items: pageRows.map((row) => toUserSummaryDto(row.blocked)),
    };
  }

  /**
   * Removes someone's follow (or pending request) on the viewer. Silent — no
   * notification — and they can follow again. Idempotent.
   */
  async removeFollower(
    viewerId: string,
    username: string,
  ): Promise<RelationshipResponseDto> {
    const follower = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!follower)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    const existing = await this.prisma.follow.findUnique({
      where: {
        followerId_followeeId: {
          followerId: follower.id,
          followeeId: viewerId,
        },
      },
      select: { status: true },
    });
    await this.prisma.follow.deleteMany({
      where: { followerId: follower.id, followeeId: viewerId },
    });

    // A declined request leaves the viewer's own pending list too.
    if (existing?.status === "PENDING") {
      await this.notifications.settleFollowRequest(viewerId, follower.id);
      this.events.emitToUser(viewerId, RealtimeEvent.FOLLOW_REQUEST_CHANGED);
    }

    return this.relationship(viewerId, username);
  }

  /** Tags listed accounts with where the viewer stands with each of them. */
  async withViewerRelation(
    viewerId: string,
    users: UserSummaryResponseDto[],
  ): Promise<ConnectionResponseDto[]> {
    const [outgoing, friendIds] = await Promise.all([
      this.prisma.follow.findMany({
        where: {
          followerId: viewerId,
          followeeId: { in: users.map((u) => u.id) },
        },
        select: { followeeId: true, status: true },
      }),
      this.listFriendIds(viewerId),
    ]);
    const status = new Map(outgoing.map((f) => [f.followeeId, f.status]));
    const friends = new Set(friendIds);

    return users.map((user) => ({
      ...user,
      following: status.get(user.id) === "ACCEPTED",
      requested: status.get(user.id) === "PENDING",
      isFriend: friends.has(user.id),
    }));
  }

  async listFollowers(userId: string): Promise<UserSummaryResponseDto[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followeeId: userId, status: "ACCEPTED" },
      orderBy: { createdAt: "desc" },
      select: { follower: { select: USER_SUMMARY_SELECT } },
    });
    return rows.map((r) => toUserSummaryDto(r.follower));
  }

  async listFollowing(userId: string): Promise<UserSummaryResponseDto[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followerId: userId, status: "ACCEPTED" },
      orderBy: { createdAt: "desc" },
      select: { followee: { select: USER_SUMMARY_SELECT } },
    });
    return rows.map((r) => toUserSummaryDto(r.followee));
  }

  /**
   * Every user id `userId` is a friend of, per `computeIsFriend` — a PRIVATE
   * account followed (their acceptance already means friend-level), or a
   * PUBLIC account followed back. Two queries, not one per candidate: the
   * leaderboard needs the whole set at once rather than a single pairwise
   * relation.
   */
  async listFriendIds(userId: string): Promise<string[]> {
    const [followees, followers] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: userId, status: "ACCEPTED" },
        select: {
          followeeId: true,
          followee: { select: { profileAccess: true } },
        },
      }),
      this.prisma.follow.findMany({
        where: { followeeId: userId, status: "ACCEPTED" },
        select: { followerId: true },
      }),
    ]);
    const followsMe = new Set(followers.map((f) => f.followerId));
    return followees
      .filter((f) =>
        computeIsFriend(
          f.followee.profileAccess,
          true,
          followsMe.has(f.followeeId),
        ),
      )
      .map((f) => f.followeeId);
  }
}
