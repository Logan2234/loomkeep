import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  LIST_LIMITS,
  type ListItemTargetType,
} from "@loomkeep/shared/contracts";
import { ActivityType, NotificationType } from "@loomkeep/shared/enums";
import { listPath } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { List, Prisma } from "@prisma/client";
import { lockFor } from "../common/advisory-lock.util";
import { AppException } from "../common/app.exception";
import { isUniqueViolation } from "../common/prisma-error.util";
import { EventsGateway } from "../events/events.gateway";
import { isSocialEnabled } from "../instance-settings/social.config";
import { notificationCopy } from "../notifications/notification-copy";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { resolveTargetSummaries } from "../reviews/review-target.mapper";
import { ActivityService } from "../social/activity.service";
import { userSummaryOf } from "../users/user-summary.queries";
import type { AddListItemBody } from "./dto/add-list-item.dto";
import type { ListItemResponseDto } from "./dto/list-item-response.dto";
import { ListAccessService } from "./list-access.service";
import { toListItemDto } from "./list.mapper";

/**
 * Moves `List.updatedAt` forward when its set of items changes, so a
 * reorder built on the previous set fails its optimistic lock (409) rather
 * than writing an order that misses or still holds an item.
 */
async function markChanged(
  tx: Prisma.TransactionClient,
  listId: string,
): Promise<void> {
  await tx.list.update({
    where: { id: listId },
    data: { updatedAt: new Date() },
  });
}

/**
 * What a list holds: adding, noting, removing and ordering its items.
 */
@Injectable()
export class ListItemService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationService,
    private readonly events: EventsGateway,
    private readonly access: ListAccessService,
  ) {}

  /** Which of the user's editable lists already contain this target, keyed by list id. */
  async membershipFor(
    userId: string,
    targetType: ListItemTargetType,
    targetId: string,
  ): Promise<Record<string, string>> {
    const rows = await this.prisma.listItem.findMany({
      where: {
        targetType,
        targetId,
        list: this.access.editableBy(userId),
      },
      select: { id: true, listId: true },
    });
    return Object.fromEntries(rows.map((r) => [r.listId, r.id]));
  }

  async addItem(
    userId: string,
    listId: string,
    dto: AddListItemBody,
  ): Promise<ListItemResponseDto> {
    const { row: list, role } = await this.access.canEdit(userId, listId);
    // Moderation removes what a list shouldn't hold; it never adds to it.
    if (role === "MODERATOR")
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ListForbidden);

    const dup = await this.prisma.listItem.findUnique({
      where: {
        listId_targetType_targetId: {
          listId,
          targetType: dto.targetType,
          targetId: dto.targetId,
        },
      },
    });
    if (dup)
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.ListItemAlreadyExists,
        undefined,
        "Already in this list",
      );

    let row;

    try {
      // Read the last position and write the next under a per-list lock:
      // two editors adding at the same moment otherwise got the same one,
      // and a ranked list's order became arbitrary.
      row = await this.prisma.$transaction(async (tx) => {
        await lockFor(tx, listId);

        if (
          (await tx.listItem.count({ where: { listId } })) >= LIST_LIMITS.items
        ) {
          throw new AppException(
            HttpStatus.CONFLICT,
            ErrorCode.ListItemLimitReached,
            { max: LIST_LIMITS.items },
          );
        }

        const last = await tx.listItem.findFirst({
          where: { listId },
          orderBy: { position: "desc" },
          select: { position: true },
        });
        await markChanged(tx, listId);
        return tx.listItem.create({
          data: {
            listId,
            targetType: dto.targetType,
            targetId: dto.targetId,
            position: last ? last.position + 1 : 0,
            addedById: userId,
          },
        });
      });
    } catch (err) {
      // Another editor added the same work since the duplicate check above.
      if (!isUniqueViolation(err)) throw err;
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.ListItemAlreadyExists,
        undefined,
        "Already in this list",
      );
    }

    await this.activity.emit({
      userId,
      type: ActivityType.LIST_ITEM_ADDED,
      domain: "LISTS",
      targetType: "LIST",
      targetId: listId,
      homeFeed: false,
    });

    this.events.emitToList(listId, "list-updated");
    const targets = await resolveTargetSummaries(this.prisma, [row]);
    const item = toListItemDto(row, targets);
    await this.notifyItemAdded(list, userId, item);
    return item;
  }

  /**
   * Fills a list an import has just created for `userId`, in the source's
   * order, in one write. None of {@link addItem}'s per-item activity or
   * notifications: the list is brand new, and hundreds of "added" events
   * would only flood the activity log. Keeps the first `LIST_LIMITS.items`
   * and returns how many it left out.
   */
  async addImportedItems(
    userId: string,
    listId: string,
    items: {
      targetType: ListItemTargetType;
      targetId: string;
      note: string | null;
    }[],
  ): Promise<number> {
    const kept = items.slice(0, LIST_LIMITS.items);
    await this.prisma.listItem.createMany({
      data: kept.map((item, position) => ({
        listId,
        targetType: item.targetType,
        targetId: item.targetId,
        note: item.note,
        position,
        addedById: userId,
      })),
      skipDuplicates: true,
    });
    return items.length - kept.length;
  }

  /**
   * Tells the list's other collaborators — the owner and every editor, minus
   * whoever added it and whoever muted the list. Whether it's pushed too is
   * each one's LIST_ITEM_ADDED setting (see NotificationService).
   */
  private async notifyItemAdded(
    list: List,
    actorId: string,
    item: ListItemResponseDto,
  ): Promise<void> {
    if (!isSocialEnabled(this.config)) return;

    const members = await this.prisma.listMember.findMany({
      where: { listId: list.id },
      select: { userId: true },
    });
    const others = [list.userId, ...members.map((m) => m.userId)].filter(
      (id) => id !== actorId,
    );
    if (others.length === 0) return;

    const mutes = await this.prisma.listNotificationMute.findMany({
      where: { listId: list.id, userId: { in: others } },
      select: { userId: true },
    });
    const muted = new Set(mutes.map((m) => m.userId));
    const recipients = await this.prisma.user.findMany({
      where: { id: { in: others.filter((id) => !muted.has(id)) } },
      select: { id: true, locale: true },
    });
    if (recipients.length === 0) return;

    const actor = await userSummaryOf(this.prisma, actorId);
    const itemTitle = item.target?.title ?? null;
    const url = listPath(list.id);
    const actorData = {
      actorUsername: actor.username,
      actorDisplayName: actor.displayName,
      listTitle: list.title,
    };

    // One unread entry per editor and list: a busy editor adding twenty
    // titles shows up once, as "added 20 titles", not twenty times. Side by
    // side, so the addition doesn't wait for each collaborator in turn.
    await Promise.all(
      recipients.map((recipient) => {
        const copy = notificationCopy(recipient.locale);
        return this.notifications.createOrGroup(
          {
            userId: recipient.id,
            type: NotificationType.LIST_ITEM_ADDED,
            title: actor.displayName,
            body: copy.listItemAdded(itemTitle, list.title),
            url,
            dedupeKey: `list-items:${list.id}:${actorId}`,
            actorId,
            data: { ...actorData, itemTitle },
          },
          (count) => ({
            body: copy.listItemsAdded(count, list.title),
            data: actorData,
          }),
        );
      }),
    );
  }

  /** Sets or clears an item's note — anyone who may edit the list's items. */
  async setItemNote(
    userId: string,
    listId: string,
    itemId: string,
    note: string | null,
  ): Promise<ListItemResponseDto> {
    const { role } = await this.access.canEdit(userId, listId);
    // Moderation removes; it doesn't write in someone else's list.
    if (role === "MODERATOR" && note?.trim())
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ListForbidden);

    const { count } = await this.prisma.listItem.updateMany({
      where: { id: itemId, listId },
      data: { note: note?.trim() || null },
    });
    if (count === 0)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListItemNotFound);

    const row = await this.prisma.listItem.findUniqueOrThrow({
      where: { id: itemId },
    });
    this.events.emitToList(listId, "list-updated");
    return toListItemDto(row, await resolveTargetSummaries(this.prisma, [row]));
  }

  async removeItem(
    userId: string,
    listId: string,
    itemId: string,
  ): Promise<void> {
    await this.access.canEdit(userId, listId);
    await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, listId);
      const { count } = await tx.listItem.deleteMany({
        where: { id: itemId, listId },
      });
      if (count === 0)
        throw new AppException(
          HttpStatus.NOT_FOUND,
          ErrorCode.ListItemNotFound,
        );
      await markChanged(tx, listId);
    });
    this.events.emitToList(listId, "list-updated");
  }

  /**
   * Full reorder: `orderedItemIds` must be exactly the list's current item
   * ids (in the new order) — a wholesale replace is simplest. Now that
   * editors can reorder concurrently, `expectedUpdatedAt` is an optimistic
   * lock on `List.updatedAt`: a stale caller gets 409 and must refetch,
   * rather than silently clobbering another editor's reorder.
   */
  async reorder(
    userId: string,
    listId: string,
    orderedItemIds: string[],
    expectedUpdatedAt: string,
  ): Promise<void> {
    await this.access.canEdit(userId, listId);

    // Under the same per-list lock as addItem/removeItem, so the item set
    // checked below is still the one the positions are written over.
    await this.prisma.$transaction(async (tx) => {
      await lockFor(tx, listId);
      const { count } = await tx.list.updateMany({
        where: { id: listId, updatedAt: new Date(expectedUpdatedAt) },
        data: { updatedAt: new Date() },
      });

      if (count === 0) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.ListStale,
          undefined,
          "This list changed since you loaded it — refresh and try again",
        );
      }

      const existing = await tx.listItem.findMany({
        where: { listId },
        select: { id: true },
      });
      const existingIds = new Set(existing.map((i) => i.id));
      const sameSet =
        existingIds.size === orderedItemIds.length &&
        orderedItemIds.every((id) => existingIds.has(id));

      if (!sameSet) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.ListReorderMismatch,
          undefined,
          "orderedItemIds must match the list's current items",
        );
      }

      // One statement, not one UPDATE per item: a list of several hundred
      // items outlasted the interactive transaction's 5 s timeout.
      const positions = orderedItemIds.map((_, position) => position);
      await tx.$executeRaw`
        UPDATE "ListItem" AS item SET "position" = ordered.position
        FROM unnest(${orderedItemIds}::text[], ${positions}::int[]) AS ordered(id, position)
        WHERE item."id" = ordered.id AND item."listId" = ${listId}`;
    });

    this.events.emitToList(listId, "list-updated");
  }
}
