import { ErrorCode } from "@loomkeep/shared/catalog";
import { type ListViewerRole, RealtimeEvent } from "@loomkeep/shared/contracts";
import { ActivityType, XpReason } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import assert from "node:assert/strict";
import { AppException } from "../common/app.exception";
import { EventsGateway } from "../events/events.gateway";
import { AchievementService } from "../gamification/achievements/achievement.service";
import { resolveTargetSummaries } from "../reviews/review-target.mapper";
import { userSummaryOf } from "../users/user-summary.queries";

import { ACHIEVEMENT_KEYS_ON_LIST_CREATED } from "../gamification/achievements/triggers";
import { XpService } from "../gamification/xp.service";
import { PrismaService } from "../prisma/prisma.service";
import { ActivityService } from "../social/activity.service";
import { VisibilityService } from "../social/visibility.service";
import { resolveOwnVisibility } from "../social/visibility.util";
import { toUserSummaryDto } from "../users/avatar.util";
import { preferencesOf } from "../users/preferences.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import type { CreateListBody } from "./dto/create-list.dto";
import type { ListDetailResponseDto } from "./dto/list-detail-response.dto";
import type { ListResponseDto } from "./dto/list-response.dto";
import type { MyListResponseDto } from "./dto/my-list-response.dto";
import type { UpdateListBody } from "./dto/update-list.dto";
import { ListAccessService } from "./list-access.service";
import { toListDto, toListItemDto } from "./list.mapper";

/** How many items feed the collage preview (1 = full cover, 2-4 = quadrants). */
const PREVIEW_ITEM_COUNT = 4;

@Injectable()
export class ListService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
    private readonly activity: ActivityService,
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
    private readonly events: EventsGateway,
    private readonly access: ListAccessService,
  ) {}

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

    return toListDto(row, await userSummaryOf(this.prisma, userId));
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
    const { row: existing, role } = await this.access.canEdit(userId, id);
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
    return toListDto(row, await userSummaryOf(this.prisma, existing.userId));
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
      where: this.access.editableBy(userId),
      orderBy: { updatedAt: "desc" },
      include: {
        items: { orderBy: { position: "asc" }, take: PREVIEW_ITEM_COUNT },
        _count: { select: { items: true } },
      },
    });

    const authorIds = [...new Set(rows.map((r) => r.userId))];
    const authors = await Promise.all(
      authorIds.map((id) => userSummaryOf(this.prisma, id)),
    );
    const authorById = new Map(authorIds.map((id, i) => [id, authors[i]]));
    const previews = await this.buildPreviews(rows);

    return rows.map((r) => {
      const author = authorById.get(r.userId);
      assert(author, "Every list owner must have a resolved author");
      return {
        ...toListDto(r, author),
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
    const { role } = await this.access.canEdit(userId, id);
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
        row.visibility,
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
      where: { username: username.toLowerCase() },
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
        resolveOwnVisibility(r.visibility, user.profileAccess, relation),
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
          r.visibility,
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
      Promise.all(authorIds.map((id) => userSummaryOf(this.prisma, id))),
      this.buildPreviews(rows),
    ]);
    const authorById = new Map(authorIds.map((id, i) => [id, authors[i]]));

    return rows.map((r) => {
      const author = authorById.get(r.userId);
      assert(author, "Every list owner must have a resolved author");
      return {
        ...toListDto(r, author),
        itemCount: r._count.items,
        previewImageUrls: previews.get(r.id) ?? [],
        role: r.userId === user.id ? ("OWNER" as const) : ("EDITOR" as const),
      };
    });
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
      userSummaryOf(this.prisma, row.userId),
      resolveTargetSummaries(this.prisma, row.items),
      isCollaborator
        ? this.prisma.listNotificationMute.findUnique({
            where: { listId_userId: { listId: id, userId: viewerId } },
          })
        : null,
    ]);
    return {
      ...toListDto(row, author),
      items: row.items.map((i) => ({
        ...toListItemDto(i, targets),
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

  /**
   * Batches the collage preview (up to `PREVIEW_ITEM_COUNT` covers, in
   * position order) for a set of lists in one pass, keyed by list id.
   */
  private async buildPreviews(
    rows: { id: string; items: { targetType: string; targetId: string }[] }[],
  ): Promise<Map<string, string[]>> {
    const targets = await resolveTargetSummaries(
      this.prisma,
      rows.flatMap((r) => r.items),
    );
    const map = new Map<string, string[]>();

    for (const r of rows) {
      const urls = r.items
        .map((i) => targets.get(`${i.targetType}:${i.targetId}`)?.imageUrl)
        .filter((u): u is string => !!u);
      map.set(r.id, urls);
    }

    return map;
  }
}
