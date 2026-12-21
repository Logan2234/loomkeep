import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  LIST_LIMITS,
  type ListItemTargetType,
  type ListViewerRole,
  MESSAGE_LIST_WORKS,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import {
  ActivityType,
  type ListVisibility,
  NotificationType,
  XpReason,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import assert from "node:assert/strict";
import { AppException } from "../common/app.exception";
import {
  CANONICAL_EXTERNAL_ID_SELECT,
  canonicalExternalId,
} from "../common/external-id.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { EventsGateway } from "../events/events.gateway";
import { AchievementService } from "../gamification/achievements/achievement.service";

import type { MessageListResponseDto } from "../chat/dto/chat-response.dto";
import type { UserSummaryResponseDto } from "../common/dto/user-summary-response.dto";
import { ACHIEVEMENT_KEYS_ON_LIST_CREATED } from "../gamification/achievements/triggers";
import { XpService } from "../gamification/xp.service";
import { notificationCopy } from "../notifications/notification-copy";
import { NotificationService } from "../notifications/notification.service";
import { deleteNotificationByDedupeKey } from "../notifications/notification.writer";
import { PrismaService } from "../prisma/prisma.service";
import type { ReviewTargetSummaryResponseDto } from "../reviews/dto/review-target-summary-response.dto";
import { ActivityService } from "../social/activity.service";
import { FollowService } from "../social/follow.service";
import { isSocialEnabled } from "../social/social.config";
import { VisibilityService } from "../social/visibility.service";
import { resolveOwnVisibility } from "../social/visibility.util";
import { toUserSummaryDto } from "../users/avatar.util";
import { preferencesOf } from "../users/preferences.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import type { AddListItemBody } from "./dto/add-list-item.dto";
import type { CreateListBody } from "./dto/create-list.dto";
import type { ListDetailResponseDto } from "./dto/list-detail-response.dto";
import type { ListItemResponseDto } from "./dto/list-item-response.dto";
import type { ListMemberResponseDto } from "./dto/list-member-response.dto";
import type { ListResponseDto } from "./dto/list-response.dto";
import type { MyListResponseDto } from "./dto/my-list-response.dto";
import type { UpdateListBody } from "./dto/update-list.dto";

/** How many items feed the collage preview (1 = full cover, 2-4 = quadrants). */
const PREVIEW_ITEM_COUNT = 4;

type ListRow = {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  kind: string;
  visibility: string;
  createdAt: Date;
  updatedAt: Date;
};

type ListItemRow = {
  id: string;
  targetType: string;
  targetId: string;
  position: number;
  addedAt: Date;
  note: string | null;
};

@Injectable()
export class ListService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
    private readonly activity: ActivityService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationService,
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
    private readonly events: EventsGateway,
    private readonly follow: FollowService,
  ) {}

  private toDto(row: ListRow, author: UserSummaryResponseDto): ListResponseDto {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      kind: row.kind as ListResponseDto["kind"],
      visibility: row.visibility as ListVisibility,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      author,
    };
  }

  private async author(userId: string): Promise<UserSummaryResponseDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: USER_SUMMARY_SELECT,
    });
    return toUserSummaryDto(user);
  }

  /** Creates a list. Not social-gated — managing your own lists always works. */
  async create(userId: string, dto: CreateListBody): Promise<ListResponseDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        profileAccess: true,
        preferences: { select: { defaultListVisibility: true } },
      },
    });
    const requested =
      dto.visibility ?? preferencesOf(user.preferences).defaultListVisibility;
    // A Figurant can create lists but never share them — clamp regardless of
    // what was requested or their configured default.
    const visibility = user.profileAccess === "GHOST" ? "PRIVATE" : requested;

    const row = await this.prisma.list.create({
      data: {
        userId,
        title: dto.title,
        description: dto.description ?? null,
        kind: dto.kind,
        visibility,
      },
    });

    await this.activity.emit({
      userId,
      type: ActivityType.LIST_CREATED,
      domain: "LISTS",
      targetType: "LIST",
      targetId: row.id,
      homeFeed: false,
    });

    // socialGated in the barème — award() itself no-ops when SOCIAL_ENABLED
    // is off, so no flag check needed here.
    await this.xp.award(userId, XpReason.LIST_CREATED, row.id);
    await this.achievements.evaluate(userId, ACHIEVEMENT_KEYS_ON_LIST_CREATED);

    // create_list is one of the onboarding checklist's steps (OnboardingService).
    this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);

    return this.toDto(row, await this.author(userId));
  }

  /**
   * Updates a list's title/description/kind/items — owner or editor
   * (ListMember), never a moderating admin. Visibility changes are owner-only: an editor could
   * otherwise expose a private list. Emits LIST_SHARED on a PRIVATE→shared
   * transition.
   */
  async update(
    userId: string,
    id: string,
    dto: UpdateListBody,
  ): Promise<ListResponseDto> {
    const { row: existing, role } = await this.canEdit(userId, id);
    // Moderation takes items off a reported list (and adminRemove deletes
    // it); it never renames it or changes who can see it.
    if (role === "MODERATOR")
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ListForbidden);

    if (dto.visibility && role === "EDITOR") {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.ListOwnerOnlyVisibility,
      );
    }

    let visibility = dto.visibility;

    if (visibility && visibility !== "PRIVATE") {
      const user = await this.prisma.user.findUniqueOrThrow({
        where: { id: existing.userId },
        select: { profileAccess: true },
      });
      // A Figurant can't share a list — clamp even if they already own one
      // that predates their switch to Figurant (already downgraded then, but
      // this also covers re-sharing attempts while still Figurant).
      if (user.profileAccess === "GHOST") visibility = "PRIVATE";
    }

    const row = await this.prisma.list.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        visibility,
        // RANKED/COLLECTION share the same storage (items + position) —
        // switching kind is a display-only change, no item migration needed.
        kind: dto.kind,
      },
    });

    if (
      role === "OWNER" &&
      dto.visibility &&
      dto.visibility !== "PRIVATE" &&
      existing.visibility === "PRIVATE"
    ) {
      await this.activity.emit({
        userId,
        type: ActivityType.LIST_SHARED,
        domain: "LISTS",
        targetType: "LIST",
        targetId: row.id,
        homeFeed: true,
      });
      await this.achievements.evaluate(
        userId,
        ACHIEVEMENT_KEYS_ON_LIST_CREATED,
      );
    }

    this.events.emitToList(id, "list-updated");
    return this.toDto(row, await this.author(existing.userId));
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.list.deleteMany({
      where: { id, userId },
    });
    if (count === 0)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);

    await this.xp.revokeBySource(userId, "List", [id]);
  }

  /**
   * Moderation removal, whoever owns the list. Returns what the decision
   * keeps as evidence once the list itself is gone.
   */
  async adminRemove(
    id: string,
    tx: Prisma.TransactionClient,
  ): Promise<{
    ownerId: string;
    title: string;
    description: string | null;
    itemCount: number;
  }> {
    const list = await tx.list.findUnique({
      where: { id },
      select: {
        userId: true,
        title: true,
        description: true,
        _count: { select: { items: true } },
      },
    });
    if (!list)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);

    await tx.list.delete({ where: { id } });
    await this.xp.revokeBySource(list.userId, "List", [id], tx);

    return {
      ownerId: list.userId,
      title: list.title,
      description: list.description,
      itemCount: list._count.items,
    };
  }

  /**
   * Every list the user can edit — owned or granted via ListMember — newest-
   * updated first, with a preview. Feeds "Ajouter à une liste": an editor
   * needs to see the lists they can add items to, not just their own.
   */
  async listEditable(userId: string): Promise<MyListResponseDto[]> {
    const rows = await this.prisma.list.findMany({
      where: this.editableBy(userId),
      orderBy: { updatedAt: "desc" },
      include: {
        items: { orderBy: { position: "asc" }, take: PREVIEW_ITEM_COUNT },
        _count: { select: { items: true } },
      },
    });

    const authorIds = [...new Set(rows.map((r) => r.userId))];
    const authors = await Promise.all(authorIds.map((id) => this.author(id)));
    const authorById = new Map(authorIds.map((id, i) => [id, authors[i]]));
    const previews = await this.buildPreviews(rows);

    return rows.map((r) => {
      const author = authorById.get(r.userId);
      assert(author, "Every list owner must have a resolved author");
      return {
        ...this.toDto(r, author),
        itemCount: r._count.items,
        previewImageUrls: previews.get(r.id) ?? [],
        role: r.userId === userId ? ("OWNER" as const) : ("EDITOR" as const),
      };
    });
  }

  /**
   * The list for its owner or an editor (ListMember) — for the edit screen.
   * Editors bypass `visibility` entirely: the membership grant is itself the
   * access decision, independent of the read-audience setting.
   */
  async getEditable(
    userId: string,
    id: string,
  ): Promise<ListDetailResponseDto> {
    const { role } = await this.canEdit(userId, id);
    return this.detail(id, userId, role);
  }

  /**
   * A list as seen by `viewerId` — own-visibility gated like Review (own
   * scope, capped by the owner's profileAccess, never facet-derived). Returns
   * null when not visible (caller 404s), so a stranger probing ids learns
   * nothing.
   */
  async getForViewer(
    viewerId: string,
    id: string,
  ): Promise<ListDetailResponseDto | null> {
    const row = await this.prisma.list.findUnique({
      where: { id },
      include: { user: { select: { id: true, profileAccess: true } } },
    });
    if (!row) return null;

    if (row.userId !== viewerId) {
      const relation = await this.visibility.getRelation(viewerId, row.user);
      const ok = resolveOwnVisibility(
        row.visibility as ListVisibility,
        row.user.profileAccess,
        relation,
      );
      if (!ok) return null;
    }

    return this.detail(
      id,
      viewerId,
      row.userId === viewerId ? "OWNER" : "VIEWER",
    );
  }

  /**
   * A user's lists visible to the viewer — their own, plus ones they edit
   * for someone else. On the profile owner's own view (`isOwnProfile`),
   * everything shows, same as "own scope" elsewhere. Otherwise each list is
   * gated by *its actual owner's* visibility/audience, not the profile being
   * viewed — being an editor never leaks a PRIVATE/FRIENDS list of someone
   * else's to a stranger just because they're browsing the editor's profile.
   */
  async listForUser(
    viewerId: string,
    username: string,
  ): Promise<MyListResponseDto[]> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true, profileAccess: true },
    });
    if (!user) return [];

    const listInclude = {
      items: {
        orderBy: { position: "asc" as const },
        take: PREVIEW_ITEM_COUNT,
      },
      _count: { select: { items: true } },
    };

    const [ownRows, editorRows] = await Promise.all([
      this.prisma.list.findMany({
        where: { userId: user.id },
        orderBy: { updatedAt: "desc" },
        include: listInclude,
      }),
      this.prisma.list.findMany({
        where: { members: { some: { userId: user.id } } },
        orderBy: { updatedAt: "desc" },
        include: {
          ...listInclude,
          user: { select: { id: true, profileAccess: true } },
        },
      }),
    ]);

    // From the relation, not the ids: an owner previewing their profile as
    // someone else must see it filtered like that someone.
    const relation = await this.visibility.getRelation(viewerId, user);
    const isOwnProfile = relation.isSelf;
    let visibleOwn = ownRows;
    let visibleEditor = editorRows;

    if (!isOwnProfile) {
      visibleOwn = ownRows.filter((r) =>
        resolveOwnVisibility(
          r.visibility as ListVisibility,
          user.profileAccess,
          relation,
        ),
      );

      const ownerRelations = new Map(
        await Promise.all(
          [...new Map(editorRows.map((r) => [r.userId, r.user])).entries()].map(
            async ([ownerId, owner]) =>
              [
                ownerId,
                await this.visibility.getRelation(viewerId, owner),
              ] as const,
          ),
        ),
      );
      visibleEditor = editorRows.filter((r) => {
        const relation = ownerRelations.get(r.userId);
        assert(
          relation,
          "Every editor list owner must have a resolved relation",
        );
        return resolveOwnVisibility(
          r.visibility as ListVisibility,
          r.user.profileAccess,
          relation,
        );
      });
    }

    const rows = [...visibleOwn, ...visibleEditor].sort(
      (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
    );

    const authorIds = [...new Set(rows.map((r) => r.userId))];
    const [authors, previews] = await Promise.all([
      Promise.all(authorIds.map((id) => this.author(id))),
      this.buildPreviews(rows),
    ]);
    const authorById = new Map(authorIds.map((id, i) => [id, authors[i]]));

    return rows.map((r) => {
      const author = authorById.get(r.userId);
      assert(author, "Every list owner must have a resolved author");
      return {
        ...this.toDto(r, author),
        itemCount: r._count.items,
        previewImageUrls: previews.get(r.id) ?? [],
        role: r.userId === user.id ? ("OWNER" as const) : ("EDITOR" as const),
      };
    });
  }

  /**
   * Lists as a message's card shows them to the viewer, by id: the ones still
   * there that they may see — own, edited, or open to them by their owner's
   * audience.
   */
  async messageCards(
    viewerId: string,
    ids: string[],
  ): Promise<Map<string, MessageListResponseDto>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.list.findMany({
      where: { id: { in: ids } },
      include: {
        user: { select: USER_SUMMARY_SELECT },
        members: { where: { userId: viewerId }, select: { userId: true } },
        items: { orderBy: { position: "asc" }, take: MESSAGE_LIST_WORKS },
        _count: { select: { items: true } },
      },
    });

    const visible: typeof rows = [];

    for (const row of rows) {
      if (
        row.userId === viewerId ||
        row.members.length > 0 ||
        resolveOwnVisibility(
          row.visibility as ListVisibility,
          row.user.profileAccess,
          await this.visibility.getRelation(viewerId, row.user),
        )
      ) {
        visible.push(row);
      }
    }

    const targets = await this.resolveTargets(visible.flatMap((r) => r.items));
    return new Map(
      visible.map((r) => [
        r.id,
        {
          id: r.id,
          title: r.title,
          kind: r.kind as MessageListResponseDto["kind"],
          visibility: r.visibility as ListVisibility,
          itemCount: r._count.items,
          works: r.items.map((i) => {
            const target = targets.get(`${i.targetType}:${i.targetId}`);
            return {
              title: target?.title ?? "",
              imageUrl: target?.imageUrl ?? null,
            };
          }),
          ownerName: r.user.displayName,
          mine: r.userId === viewerId,
          updatedAt: r.updatedAt.toISOString(),
        },
      ]),
    );
  }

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
        list: this.editableBy(userId),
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
    const { row: list, role } = await this.canEdit(userId, listId);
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
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${listId}::text))`;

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
        await this.markChanged(tx, listId);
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
    const targets = await this.resolveTargets([row]);
    const item = this.toItemDto(row, targets);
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
    list: ListRow,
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

    const actor = await this.author(actorId);
    const itemTitle = item.target?.title ?? null;
    const url = `/app/lists/${list.id}`;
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
    const { role } = await this.canEdit(userId, listId);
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
    return this.toItemDto(row, await this.resolveTargets([row]));
  }

  async removeItem(
    userId: string,
    listId: string,
    itemId: string,
  ): Promise<void> {
    await this.canEdit(userId, listId);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${listId}::text))`;
      const { count } = await tx.listItem.deleteMany({
        where: { id: itemId, listId },
      });
      if (count === 0)
        throw new AppException(
          HttpStatus.NOT_FOUND,
          ErrorCode.ListItemNotFound,
        );
      await this.markChanged(tx, listId);
    });
    this.events.emitToList(listId, "list-updated");
  }

  /**
   * Moves `List.updatedAt` forward when its set of items changes, so a
   * reorder built on the previous set fails its optimistic lock (409) rather
   * than writing an order that misses or still holds an item.
   */
  private async markChanged(
    tx: Prisma.TransactionClient,
    listId: string,
  ): Promise<void> {
    await tx.list.update({
      where: { id: listId },
      data: { updatedAt: new Date() },
    });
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
    await this.canEdit(userId, listId);

    // Under the same per-list lock as addItem/removeItem, so the item set
    // checked below is still the one the positions are written over.
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${listId}::text))`;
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

  /** Everyone with edit access to `id`, besides the owner — owner only. */
  async listMembers(
    userId: string,
    id: string,
  ): Promise<ListMemberResponseDto[]> {
    await this.ownList(userId, id);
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
    await this.ownList(userId, id);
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
    const list = await this.ownList(userId, id);

    const target = await this.prisma.user.findUnique({
      where: { username },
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

    const owner = await this.author(userId);
    const copy = await this.notifications.copyFor(target.id);
    await this.notifications.create({
      userId: target.id,
      type: NotificationType.LIST_MEMBER_ADDED,
      title: owner.displayName,
      body: copy.listEditorAdded(list.title),
      url: `/app/lists/${id}`,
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
    if (userId !== memberUserId) await this.ownList(userId, id);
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
    await this.canEdit(userId, id);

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

  private async ownList(userId: string, id: string): Promise<ListRow> {
    const row = await this.prisma.list.findUnique({ where: { id } });
    if (!row)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);
    if (row.userId !== userId)
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ListForbidden);
    return row;
  }

  /**
   * The lists `canEdit` lets this user edit, as a query: their own, and the
   * ones they are a member of only while Social is on.
   */
  private editableBy(userId: string): Prisma.ListWhereInput {
    return isSocialEnabled(this.config)
      ? { OR: [{ userId }, { members: { some: { userId } } }] }
      : { userId };
  }

  /**
   * Owner, editor, or an admin moderating a reported list. Membership only
   * grants access while Social is on — ListMember rows can only be created
   * through the social-gated add-member endpoint, so this is a defensive
   * check, not an active feature gate.
   */
  private async canEdit(
    userId: string,
    id: string,
  ): Promise<{
    row: ListRow;
    role: Extract<ListViewerRole, "OWNER" | "EDITOR" | "MODERATOR">;
  }> {
    const row = await this.prisma.list.findUnique({ where: { id } });
    if (!row)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);
    if (row.userId === userId) return { row, role: "OWNER" };

    if (isSocialEnabled(this.config)) {
      const member = await this.prisma.listMember.findUnique({
        where: { listId_userId: { listId: id, userId } },
      });
      if (member) return { row, role: "EDITOR" };
    }

    if (await this.isModeratorOf(userId, id)) return { row, role: "MODERATOR" };

    throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.ListForbidden);
  }

  /**
   * Only while a report is pending: an admin gets no standing access to
   * private lists, just enough to fix the one being moderated.
   */
  private async isModeratorOf(
    userId: string,
    listId: string,
  ): Promise<boolean> {
    const [user, report] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      }),
      this.prisma.report.findFirst({
        where: { targetType: "LIST", targetId: listId, status: "PENDING" },
        select: { id: true },
      }),
    ]);
    return user?.role === "ADMIN" && report !== null;
  }

  private async detail(
    id: string,
    viewerId: string,
    viewerRole: ListViewerRole,
  ): Promise<ListDetailResponseDto> {
    const row = await this.prisma.list.findUniqueOrThrow({
      where: { id },
      include: {
        items: {
          orderBy: { position: "asc" },
          include: { addedBy: { select: USER_SUMMARY_SELECT } },
        },
        members: { select: { userId: true } },
      },
    });
    // Who edits a list stays between its collaborators: a viewer learns
    // neither that it has editors nor who added what.
    const isCollaborator = viewerRole !== "VIEWER";
    const collaborative = isCollaborator && row.members.length > 0;
    const current = new Set([row.userId, ...row.members.map((m) => m.userId)]);
    const [author, targets, mute] = await Promise.all([
      this.author(row.userId),
      this.resolveTargets(row.items),
      isCollaborator
        ? this.prisma.listNotificationMute.findUnique({
            where: { listId_userId: { listId: id, userId: viewerId } },
          })
        : null,
    ]);
    return {
      ...this.toDto(row, author),
      items: row.items.map((i) => ({
        ...this.toItemDto(i, targets),
        // `null` means a former collaborator: left the list or deleted
        // their account.
        ...(collaborative && {
          addedBy:
            i.addedBy && current.has(i.addedBy.id)
              ? toUserSummaryDto(i.addedBy)
              : null,
        }),
      })),
      viewerRole,
      collaborative,
      notificationsMuted: mute !== null,
    };
  }

  private toItemDto(
    row: ListItemRow,
    targets: Map<string, ReviewTargetSummaryResponseDto>,
  ): ListItemResponseDto {
    return {
      id: row.id,
      targetType: row.targetType as ListItemTargetType,
      targetId: row.targetId,
      position: row.position,
      addedAt: row.addedAt.toISOString(),
      note: row.note,
      target: targets.get(`${row.targetType}:${row.targetId}`) ?? null,
    };
  }

  /**
   * Batches the collage preview (up to `PREVIEW_ITEM_COUNT` covers, in
   * position order) for a set of lists in one pass, keyed by list id.
   */
  private async buildPreviews(
    rows: { id: string; items: { targetType: string; targetId: string }[] }[],
  ): Promise<Map<string, string[]>> {
    const targets = await this.resolveTargets(rows.flatMap((r) => r.items));
    const map = new Map<string, string[]>();

    for (const r of rows) {
      const urls = r.items
        .map((i) => targets.get(`${i.targetType}:${i.targetId}`)?.imageUrl)
        .filter((u): u is string => !!u);
      map.set(r.id, urls);
    }

    return map;
  }

  /**
   * Resolves display info (title + cover + href) for a batch of list items,
   * grouped per type — same pattern as ReviewService.resolveTargets, kept as
   * a separate copy here since list items are work-level only (no
   * SEASON/EPISODE) and the two services aren't otherwise coupled.
   */
  private async resolveTargets(
    rows: { targetType: string; targetId: string }[],
  ): Promise<Map<string, ReviewTargetSummaryResponseDto>> {
    const idsByType = new Map<string, string[]>();

    for (const r of rows) {
      const arr = idsByType.get(r.targetType) ?? [];
      arr.push(r.targetId);
      idsByType.set(r.targetType, arr);
    }

    const map = new Map<string, ReviewTargetSummaryResponseDto>();

    const add = (
      type: string,
      items: {
        id: string;
        title: string;
        image: string | null;
        href: string | null;
      }[],
    ) => {
      for (const i of items) {
        map.set(`${type}:${i.id}`, {
          title: i.title,
          imageUrl: i.image,
          href: i.href,
        });
      }
    };

    const mediaIds = idsByType.get("MEDIA");

    if (mediaIds?.length) {
      const items = await this.prisma.mediaItem.findMany({
        where: { id: { in: mediaIds } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          type: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      });
      add(
        "MEDIA",
        items.map((i) => ({
          id: i.id,
          title: i.title,
          image: i.coverUrl,
          href: this.detailHref(
            "media",
            canonicalExternalId(i, i.externalIds),
            i.type.toLowerCase(),
          ),
        })),
      );
    }

    const gameIds = idsByType.get("GAME");

    if (gameIds?.length) {
      const items = await this.prisma.gameItem.findMany({
        where: { id: { in: gameIds } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      });
      add(
        "GAME",
        items.map((i) => ({
          id: i.id,
          title: i.title,
          image: i.coverUrl,
          href: this.detailHref("games", canonicalExternalId(i, i.externalIds)),
        })),
      );
    }

    const bookIds = idsByType.get("BOOK");

    if (bookIds?.length) {
      const items = await this.prisma.bookItem.findMany({
        where: { id: { in: bookIds } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      });
      add(
        "BOOK",
        items.map((i) => ({
          id: i.id,
          title: i.title,
          image: i.coverUrl,
          href: this.detailHref("books", canonicalExternalId(i, i.externalIds)),
        })),
      );
    }

    const musicIds = idsByType.get("MUSIC");

    if (musicIds?.length) {
      const items = await this.prisma.musicItem.findMany({
        where: { id: { in: musicIds } },
        select: {
          id: true,
          title: true,
          coverUrl: true,
          ...CANONICAL_EXTERNAL_ID_SELECT,
        },
      });
      add(
        "MUSIC",
        items.map((i) => ({
          id: i.id,
          title: i.title,
          image: i.coverUrl,
          href: this.detailHref("music", canonicalExternalId(i, i.externalIds)),
        })),
      );
    }

    return map;
  }

  private detailHref(
    domain: "media" | "games" | "books" | "music",
    sourceId: string,
    mediaType?: string,
  ): string | null {
    if (!sourceId) return null;
    return domain === "media"
      ? `/app/media/${mediaType}/${sourceId}`
      : `/app/${domain}/${sourceId}`;
  }
}

const memberNotificationKey = (listId: string, userId: string) =>
  `list-member:${listId}:${userId}`;
