import { ErrorCode } from "@loomkeep/shared/catalog";
import { NotificationType } from "@loomkeep/shared/enums";
import { listPath } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import type { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import { isUniqueViolation } from "../common/prisma-error.util";
import { EventsGateway } from "../events/events.gateway";
import { NotificationService } from "../notifications/notification.service";
import { deleteNotificationByDedupeKey } from "../notifications/notification.writer";
import { PrismaService } from "../prisma/prisma.service";
import { FollowService } from "../social/follow.service";
import { toUserSummaryDto } from "../users/avatar.util";
import { userSummaryOf } from "../users/user-summary.queries";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import type { ListMemberResponseDto } from "./dto/list-member-response.dto";
import { ListAccessService } from "./list-access.service";

const memberNotificationKey = (listId: string, userId: string) =>
  `list-member:${listId}:${userId}`;

/**
 * The members a list's owner lets edit it.
 */
@Injectable()
export class ListMemberService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly events: EventsGateway,
    private readonly follow: FollowService,
    private readonly access: ListAccessService,
  ) {}

  /** Everyone with edit access to `id`, besides the owner — owner only. */
  async listMembers(
    userId: string,
    id: string,
  ): Promise<ListMemberResponseDto[]> {
    await this.access.ownList(userId, id);
    const rows = await this.prisma.listMember.findMany({
      where: { listId: id },
      orderBy: { createdAt: "asc" },
      include: { user: { select: USER_SUMMARY_SELECT } },
    });
    return rows.map((r) => ({
      user: toUserSummaryDto(r.user),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * The owner's friends who don't edit this list yet — the only people they
   * can add. Owner only.
   */
  async memberCandidates(
    userId: string,
    id: string,
  ): Promise<UserSummaryResponseDto[]> {
    await this.access.ownList(userId, id);
    const [friendIds, members] = await Promise.all([
      this.follow.listFriendIds(userId),
      this.prisma.listMember.findMany({
        where: { listId: id },
        select: { userId: true },
      }),
    ]);
    const editors = new Set(members.map((m) => m.userId));
    const users = await this.prisma.user.findMany({
      where: { id: { in: friendIds.filter((f) => !editors.has(f)) } },
      select: USER_SUMMARY_SELECT,
      orderBy: { displayName: "asc" },
    });
    return users.map(toUserSummaryDto);
  }

  /**
   * Grants `username` edit access to the list — owner only, social-gated,
   * and only for one of the owner's friends. Notifies the invited user
   * in-app.
   */
  async addMember(
    userId: string,
    id: string,
    username: string,
  ): Promise<ListMemberResponseDto> {
    const list = await this.access.ownList(userId, id);

    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: USER_SUMMARY_SELECT,
    });
    if (!target)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

    if (target.id === userId) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ListCannotAddSelf,
      );
    }

    const friendIds = await this.follow.listFriendIds(userId);

    if (!friendIds.includes(target.id)) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.ListMemberNotFriend,
      );
    }

    const existing = await this.prisma.listMember.findUnique({
      where: { listId_userId: { listId: id, userId: target.id } },
    });
    if (existing)
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.ListMemberAlreadyEditor,
      );

    // The check above can lose to a concurrent add (double click): same answer.
    const row = await this.prisma.listMember
      .create({ data: { listId: id, userId: target.id } })
      .catch((err: unknown) => {
        if (!isUniqueViolation(err)) throw err;
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.ListMemberAlreadyEditor,
        );
      });

    const owner = await userSummaryOf(this.prisma, userId);
    const copy = await this.notifications.copyFor(target.id);
    await this.notifications.create({
      userId: target.id,
      type: NotificationType.LIST_MEMBER_ADDED,
      title: owner.displayName,
      body: copy.listEditorAdded(list.title),
      url: listPath(id),
      dedupeKey: memberNotificationKey(id, target.id),
      actorId: userId,
      data: {
        actorUsername: owner.username,
        actorDisplayName: owner.displayName,
        listTitle: list.title,
      },
    });

    this.events.emitToList(id, "list-updated");
    return {
      user: toUserSummaryDto(target),
      createdAt: row.createdAt.toISOString(),
    };
  }

  /**
   * Revokes edit access — the owner can remove anyone; an editor can only
   * remove themselves (leave the list). Social-gated either way, since it
   * only ever acts on a ListMember row.
   */
  async removeMember(
    userId: string,
    id: string,
    memberUserId: string,
  ): Promise<void> {
    if (userId !== memberUserId) await this.access.ownList(userId, id);
    const { count } = await this.prisma.listMember.deleteMany({
      where: { listId: id, userId: memberUserId },
    });
    if (count === 0)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.ListMembershipNotFound,
      );
    // A mute belongs to the membership: someone re-added later starts fresh.
    await this.prisma.listNotificationMute.deleteMany({
      where: { listId: id, userId: memberUserId },
    });
    // So does the "added as editor" notification: left in place, its dedupe
    // key would swallow the one a later re-invitation sends.
    await deleteNotificationByDedupeKey(
      this.prisma,
      memberUserId,
      memberNotificationKey(id, memberUserId),
    );
    this.events.emitToList(id, "list-updated");
    await this.events.evictFromList(id, memberUserId);
  }

  /** Turns this list's notifications off, or back on, for the caller. */
  async setNotificationsMuted(
    userId: string,
    id: string,
    muted: boolean,
  ): Promise<void> {
    await this.access.canEdit(userId, id);

    if (muted) {
      await this.prisma.listNotificationMute.createMany({
        data: [{ listId: id, userId }],
        skipDuplicates: true,
      });
    } else {
      await this.prisma.listNotificationMute.deleteMany({
        where: { listId: id, userId },
      });
    }
  }

  /**
   * Called by account deletion, right before the `User` row is removed. A
   * list with no editors just cascades away via the FK as before — but a
   * list with at least one editor now survives: ownership passes to the
   * earliest-added editor rather than silently destroying shared work the
   * group built together. (Doesn't re-clamp visibility for a GHOST new
   * owner — same as any other transfer, that only happens on an explicit
   * `update()` call.)
   */
  async reassignOwnedListsOnAccountDeletion(userId: string): Promise<void> {
    const rows = await this.prisma.list.findMany({
      where: { userId },
      select: {
        id: true,
        members: {
          orderBy: { createdAt: "asc" },
          take: 1,
          select: { userId: true },
        },
      },
    });

    for (const row of rows) {
      const newOwner = row.members[0];
      if (!newOwner) continue;

      await this.prisma.$transaction([
        this.prisma.list.update({
          where: { id: row.id },
          data: { userId: newOwner.userId },
        }),
        this.prisma.listMember.delete({
          where: {
            listId_userId: { listId: row.id, userId: newOwner.userId },
          },
        }),
      ]);
    }
  }
}
