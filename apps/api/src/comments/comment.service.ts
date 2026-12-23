import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  CHAT_SEARCH_MIN_LENGTH,
  COMMENT_REACTION_NOTIFY_THRESHOLD,
  RealtimeEvent,
  type PagedResult,
} from "@loomkeep/shared/contracts";
import {
  NotificationType,
  ProfileAccess,
  XpReason,
  type Emote,
  type WorkTargetType,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { isChatEnabled } from "../chat/chat.config";
import { AppException } from "../common/app.exception";
import {
  DEFAULT_PAGE_SIZE,
  parsePageQuery,
  toPagedResult,
  type ParsedPage,
} from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { AchievementService } from "../gamification/achievements/achievement.service";
import {
  resolveWorkHref,
  resolveWorkLink,
  workTargetExists,
} from "../work/work-href.util";

import type { AdminUserCommentResponseDto } from "../admin/dto/admin-user-comment-response.dto";
import { ACHIEVEMENT_KEYS_ON_COMMENT_POSTED } from "../gamification/achievements/triggers";
import { isGamificationEnabled } from "../gamification/gamification.config";
import { fetchXpByUser, withXp } from "../gamification/xp-lookup.util";
import { isCommentWorthXp } from "../gamification/xp-rules";
import { XpService } from "../gamification/xp.service";
import { NotificationAction } from "../notifications/notification-action";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { BlockService } from "../social/block.service";
import { anonymizeAuthor } from "../social/pseudonym.util";
import { VisibilityService } from "../social/visibility.service";
import { toUserSummaryDto } from "../users/avatar.util";
import { USER_SUMMARY_SELECT } from "../users/user.queries";
import type { CommentMentionResponseDto } from "./dto/comment-mention-response.dto";
import type { CommentMentionBody } from "./dto/comment-mention.dto";
import type { CommentReactionSummaryResponseDto } from "./dto/comment-reaction-summary-response.dto";
import type { CommentResponseDto } from "./dto/comment-response.dto";
import type { CreateCommentBody } from "./dto/create-comment.dto";
import type { UpdateCommentBody } from "./dto/update-comment.dto";

// Alias kept only so CommentController's existing import still resolves —
// the page size itself is now the shared one from pagination.util.
export { DEFAULT_PAGE_SIZE as COMMENT_PAGE_SIZE } from "../common/pagination.util";

const EXCERPT_LENGTH = 120;

/**
 * How many replies a top-level comment carries inline in a list page. A
 * thread has no cap on replies, so embedding all of them made one popular
 * comment able to grow the response without bound — the rest now comes from
 * `listReplies` on demand.
 */
export const REPLY_PREVIEW_LIMIT = 3;
const COMMENT_SEARCH_LIMIT = 20;

const AUTHOR_SELECT = {
  ...USER_SUMMARY_SELECT,
  // Only ever used locally to build the withXp gating map below — never
  // forwarded to toUserSummaryDto/the client (that would leak the setting
  // itself, not just its effect).
  preferences: { select: { hideProgression: true } },
} satisfies Prisma.UserSelect;

type CommentAuthor = {
  id: string;
  username: string;
  displayName: string;
  profileAccess: ProfileAccess;
  avatarUpdatedAt: Date | null;
  preferences: { hideProgression: boolean } | null;
};

type CommentRow = {
  id: string;
  targetType: string;
  targetId: string;
  parentId: string | null;
  authorId: string | null;
  text: string | null;
  spoilerTag: boolean;
  editedAt: Date | null;
  deletedAt: Date | null;
  deletedByAdmin: boolean;
  createdAt: Date;
  updatedAt: Date;
  // Null once the author's account has been deleted (authorId SetNull) —
  // the content stays, the client renders "Utilisateur supprimé".
  author: CommentAuthor | null;
  mentions?: {
    userId: string;
    start: number;
    user: { id: string; username: string } | null;
  }[];
  // Only on rows read by `list`: the inline reply preview and the total the
  // preview is a subset of.
  replies?: CommentRow[];
  _count?: { replies: number };
};

const MENTION_SELECT = {
  userId: true,
  start: true,
  user: { select: { id: true, username: true } },
} satisfies Prisma.CommentMentionSelect;

@Injectable()
export class CommentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly visibility: VisibilityService,
    private readonly notifications: NotificationService,
    private readonly xp: XpService,
    private readonly config: ConfigService,
    private readonly achievements: AchievementService,
    private readonly blocks: BlockService,
    private readonly events: EventsGateway,
  ) {}

  /**
   * A page of top-level comments for a target (newest first, YouTube-style),
   * each carrying only its {@link REPLY_PREVIEW_LIMIT} most recent replies
   * (oldest first within the preview, conversation order) plus a total in
   * `replyCount` — `listReplies` serves the rest. Rows from a blocked
   * relationship (either direction) are dropped after the page is fetched, so
   * a page can come back smaller than `limit` when blocks are involved —
   * accepted, matches how listForTarget already filters reviews.
   */
  async list(
    viewerId: string,
    targetType: WorkTargetType,
    targetId: string,
    page: ParsedPage = parsePageQuery(undefined, undefined, DEFAULT_PAGE_SIZE),
  ): Promise<PagedResult<CommentResponseDto>> {
    const { skip, take, limit } = page;
    const rows = (await this.prisma.comment.findMany({
      where: { targetType, targetId, parentId: null },
      // Newest first (YouTube-style) — a fresh comment is visible right away
      // instead of requiring "load more" clicks through the whole history.
      // Replies stay oldest-first (conversation order) — see below.
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: take + 1,
      include: {
        author: { select: AUTHOR_SELECT },
        mentions: { select: MENTION_SELECT },
        // Negative take against an ascending order = the *last* N rows, still
        // returned oldest-first, so the preview reads as the tail of the
        // conversation without a second sort here.
        replies: {
          where: { deletedAt: null },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: -REPLY_PREVIEW_LIMIT,
          include: {
            author: { select: AUTHOR_SELECT },
            mentions: { select: MENTION_SELECT },
          },
        },
        _count: { select: { replies: { where: { deletedAt: null } } } },
      },
    })) as CommentRow[];

    const { items: pageRows, hasMore } = toPagedResult(rows, limit);
    const visible = await this.filterBlocked(viewerId, pageRows);

    const previewRows = visible.flatMap((c) => c.replies ?? []);
    const visibleReplies = await this.filterBlocked(viewerId, previewRows);
    const visibleReplyIds = new Set(visibleReplies.map((r) => r.id));

    const toDtoWithMask = await this.dtoMapper(viewerId, [
      ...visible,
      ...visibleReplies,
    ]);

    const items = await Promise.all(
      visible.map(async (c) => {
        const dto = await toDtoWithMask(c);
        dto.replies = await Promise.all(
          (c.replies ?? [])
            .filter((r) => visibleReplyIds.has(r.id))
            .map(toDtoWithMask),
        );
        // Not block-filtered, unlike `replies` above: that would mean running
        // every reply of every comment through block lookups just to subtract
        // the few a block hides. The count can therefore read one or two high
        // for a viewer with blocks — the reply list itself stays correct.
        dto.replyCount = c._count?.replies ?? 0;
        return dto;
      }),
    );

    return { items, hasMore };
  }

  /**
   * Comments and replies of one discussion containing `query`, newest
   * first — searched from Messages, with the same minimum length.
   */
  async search(
    viewerId: string,
    targetType: WorkTargetType,
    targetId: string,
    query: string,
  ): Promise<CommentResponseDto[]> {
    const needle = query.trim();
    if (needle.length < CHAT_SEARCH_MIN_LENGTH) return [];

    const rows = (await this.prisma.comment.findMany({
      where: {
        targetType,
        targetId,
        deletedAt: null,
        text: { contains: needle, mode: "insensitive" },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: COMMENT_SEARCH_LIMIT,
      include: {
        author: { select: AUTHOR_SELECT },
        mentions: { select: MENTION_SELECT },
      },
    })) as CommentRow[];
    const visible = await this.filterBlocked(viewerId, rows);
    const toDto = await this.dtoMapper(viewerId, visible);
    return Promise.all(visible.map(toDto));
  }

  /**
   * A page of one comment's replies, newest first — the client accumulates
   * pages and reverses them for display, so "show earlier replies" keeps
   * walking backwards from the preview `list` already returned instead of
   * restarting at the top of the thread.
   */
  async listReplies(
    viewerId: string,
    parentId: string,
    page: ParsedPage = parsePageQuery(undefined, undefined, DEFAULT_PAGE_SIZE),
  ): Promise<PagedResult<CommentResponseDto>> {
    const { skip, take, limit } = page;
    const rows = (await this.prisma.comment.findMany({
      where: { parentId, deletedAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: take + 1,
      include: {
        author: { select: AUTHOR_SELECT },
        mentions: { select: MENTION_SELECT },
      },
    })) as CommentRow[];

    const { items: pageRows, hasMore } = toPagedResult(rows, limit);
    const visible = await this.filterBlocked(viewerId, pageRows);
    const toDtoWithMask = await this.dtoMapper(viewerId, visible);

    return { items: await Promise.all(visible.map(toDtoWithMask)), hasMore };
  }

  /**
   * Loads the reaction and XP lookups every row in `rows` needs, once, and
   * returns the row-to-DTO mapper closed over them — the alternative is those
   * two queries per comment.
   */
  private async dtoMapper(
    viewerId: string,
    rows: CommentRow[],
  ): Promise<(row: CommentRow) => Promise<CommentResponseDto>> {
    const authorIds = rows
      .map((c) => c.author?.id)
      .filter((id): id is string => !!id);
    const [[reactionMap, myReactionMap], xpMap] = await Promise.all([
      this.loadReactions(
        viewerId,
        rows.map((c) => c.id),
      ),
      fetchXpByUser(this.prisma, [...new Set(authorIds)]),
    ]);
    // Same rows AUTHOR_SELECT already fetched for profileAccess/anonymized —
    // reused here instead of a second query (see xp-lookup.util.ts's doc
    // comment on withXp).
    const hideProgressionByUser = new Map(
      rows
        .filter(
          (c): c is typeof c & { author: NonNullable<typeof c.author> } =>
            !!c.author,
        )
        .map((c) => [
          c.author.id,
          c.author.preferences?.hideProgression ?? false,
        ]),
    );

    return (row) =>
      this.toDto(
        row,
        reactionMap,
        myReactionMap,
        viewerId,
        xpMap,
        hideProgressionByUser,
      );
  }

  /** Total comment count (top-level + replies, deleted excluded) for a target. */
  async count(targetType: WorkTargetType, targetId: string): Promise<number> {
    return this.prisma.comment.count({
      where: { targetType, targetId, deletedAt: null },
    });
  }

  /**
   * People who most recently spoke in a thread, for the mention picker. This
   * is intentionally scoped to the thread: mentions stay conversational and
   * never turn into a global people search.
   */
  async participants(
    viewerId: string,
    targetType: WorkTargetType,
    targetId: string,
    query?: string,
  ) {
    const username = query?.trim().toLowerCase();
    const rows = await this.prisma.comment.findMany({
      where: {
        targetType,
        targetId,
        deletedAt: null,
        authorId: { not: null },
        author: {
          is: {
            profileAccess: { not: ProfileAccess.GHOST },
            ...(username
              ? { username: { contains: username, mode: "insensitive" } }
              : {}),
          },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      distinct: ["authorId"],
      // Collect a few extra rows before block filtering, so a blocked recent
      // author does not leave an otherwise busy conversation empty.
      take: 20,
      select: {
        authorId: true,
        author: { select: AUTHOR_SELECT },
      },
    });

    const participants = [];

    for (const row of rows) {
      if (!row.author) continue;
      if (row.authorId === viewerId) continue;
      const relation = await this.visibility.getRelation(viewerId, {
        id: row.author.id,
        profileAccess: row.author.profileAccess,
      });
      if (relation.blocking || relation.blockedByTarget) continue;
      participants.push(toUserSummaryDto(row.author));
      if (participants.length === 5) break;
    }

    return participants;
  }

  /** Comments authored by a user, for the admin user drawer's "Commentaires" shortcut. */
  async listByAuthor(authorId: string): Promise<AdminUserCommentResponseDto[]> {
    const rows = await this.prisma.comment.findMany({
      where: { authorId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: DEFAULT_PAGE_SIZE,
      select: {
        id: true,
        text: true,
        targetType: true,
        targetId: true,
        createdAt: true,
      },
    });

    return Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        excerpt: (r.text ?? "").slice(0, EXCERPT_LENGTH),
        href: await resolveWorkHref(this.prisma, r.targetType, r.targetId),
        createdAt: r.createdAt.toISOString(),
      })),
    );
  }

  async create(
    authorId: string,
    body: CreateCommentBody,
  ): Promise<CommentResponseDto> {
    let parent: {
      id: string;
      authorId: string | null;
      targetType: WorkTargetType;
      targetId: string;
    } | null = null;

    if (body.parentId) {
      const found = await this.prisma.comment.findUnique({
        where: { id: body.parentId },
        select: {
          id: true,
          authorId: true,
          parentId: true,
          deletedAt: true,
          targetType: true,
          targetId: true,
        },
      });

      if (!found || found.deletedAt || found.parentId) {
        // Flat + one level: replying to a reply is rejected, the client
        // should have offered "reply" only on top-level comments.
        throw new AppException(
          HttpStatus.NOT_FOUND,
          ErrorCode.CommentParentNotFound,
        );
      }

      parent = found;
    }

    // A reply always targets whatever its parent targets — trusting the
    // client's own targetType/targetId here would let a reply's masking rules
    // (e.g. MUSIC, never masked) diverge from the thread it actually lives in.
    const targetType = parent?.targetType ?? body.targetType;
    const targetId = parent?.targetId ?? body.targetId;

    // Only for a root comment: a reply inherits its parent's target, which was
    // checked when that parent was created. The WorkTarget foreign key would
    // refuse a made-up targetId too, but as a 500; this answers 404.
    if (
      !parent &&
      !(await workTargetExists(this.prisma, targetType, targetId))
    ) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.CommentUnknownTargetType,
      );
    }

    await this.ensureParticipationAllowed(authorId, targetType, targetId);

    if (parent?.authorId) {
      await this.ensureInteractionNotBlocked(authorId, parent.authorId);
    }

    const spoilerTag = targetType === "MUSIC" ? false : !!body.spoilerTag;
    const mentions = await this.resolveMentions(
      authorId,
      targetType,
      targetId,
      body.text,
      body.mentions,
    );

    const row = await this.prisma.comment.create({
      data: {
        targetType,
        targetId,
        parentId: body.parentId ?? null,
        authorId,
        text: body.text,
        spoilerTag,
        mentions: {
          create: mentions,
        },
      },
      include: {
        author: { select: AUTHOR_SELECT },
        mentions: { select: MENTION_SELECT },
      },
    });

    await this.notifyOnCreate(
      authorId,
      row,
      parent,
      mentions.map((mention) => mention.userId),
    );
    this.events.emitToCommentsThread(targetType, targetId, "comment-changed");
    await this.followThread(authorId, targetType, targetId);

    // Checked here rather than left to award() (which credits blindly) —
    // unlike the review text-length case, a too-short comment is a frequent,
    // immediate scenario, not a rare edge case worth deferring to the
    // nightly reconciliation.
    if (isCommentWorthXp(row.text)) {
      await this.xp.award(authorId, XpReason.COMMENT_POSTED, row.id);
    }

    // first_comment/chatterbox_*/icebreaker unlock off any posted comment,
    // independent of the XP threshold above.
    await this.achievements.evaluate(
      authorId,
      ACHIEVEMENT_KEYS_ON_COMMENT_POSTED,
    );

    // "comment" is one of the onboarding checklist's steps (OnboardingService).
    this.events.emitToUser(authorId, RealtimeEvent.ONBOARDING_UPDATED);

    const [[reactionMap, myReactionMap], xpMap] = await Promise.all([
      this.loadReactions(authorId, [row.id]),
      fetchXpByUser(this.prisma, [authorId]),
    ]);
    const hideProgressionByUser = new Map(
      row.author
        ? [[row.author.id, row.author.preferences?.hideProgression ?? false]]
        : [],
    );
    const dto = await this.toDto(
      row,
      reactionMap,
      myReactionMap,
      authorId,
      xpMap,
      hideProgressionByUser,
    );
    dto.replies = [];
    return dto;
  }

  async update(
    authorId: string,
    id: string,
    body: UpdateCommentBody,
  ): Promise<CommentResponseDto> {
    const existing = await this.prisma.comment.findUnique({ where: { id } });
    if (!existing || existing.deletedAt)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.CommentNotFound);
    if (existing.authorId !== authorId)
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.CommentForbidden);

    const spoilerTag =
      existing.targetType === "MUSIC" ? false : !!body.spoilerTag;
    const mentions = await this.resolveMentions(
      authorId,
      existing.targetType as WorkTargetType,
      existing.targetId,
      body.text,
      body.mentions,
    );

    const row = await this.prisma.comment.update({
      where: { id },
      data: {
        text: body.text,
        spoilerTag,
        // Saved unchanged, it isn't "modifié".
        ...(existing.text !== body.text || existing.spoilerTag !== spoilerTag
          ? { editedAt: new Date() }
          : {}),
        mentions: {
          deleteMany: {},
          create: mentions,
        },
      },
      include: {
        author: { select: AUTHOR_SELECT },
        mentions: { select: MENTION_SELECT },
      },
    });
    this.events.emitToCommentsThread(
      existing.targetType,
      existing.targetId,
      "comment-changed",
    );

    const [[reactionMap, myReactionMap], xpMap] = await Promise.all([
      this.loadReactions(authorId, [row.id]),
      fetchXpByUser(this.prisma, [authorId]),
    ]);
    const hideProgressionByUser = new Map(
      row.author
        ? [[row.author.id, row.author.preferences?.hideProgression ?? false]]
        : [],
    );
    const dto = await this.toDto(
      row,
      reactionMap,
      myReactionMap,
      authorId,
      xpMap,
      hideProgressionByUser,
    );
    dto.replies = [];
    return dto;
  }

  /** Soft-delete: clears the text and tombstones the row so replies stay attached. */
  async remove(authorId: string, id: string): Promise<void> {
    const existing = await this.prisma.comment.findUnique({ where: { id } });
    if (!existing || existing.deletedAt)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.CommentNotFound);
    if (existing.authorId !== authorId)
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.CommentForbidden);

    await this.softDelete(id, false);
    await this.xp.revokeBySource(authorId, "Comment", [id]);
    this.events.emitToCommentsThread(
      existing.targetType,
      existing.targetId,
      "comment-changed",
    );
  }

  /**
   * Admin takedown (moderation): same tombstone, no ownership check. Returns
   * the pre-tombstone author/text so the caller can build the DSA art. 17
   * notice (and keep an evidence snapshot) before the public text is nulled.
   */
  async adminRemove(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{
    authorId: string | null;
    text: string | null;
    targetType: string;
    targetId: string;
  }> {
    const db = tx ?? this.prisma;
    const existing = await db.comment.findUnique({ where: { id } });
    if (!existing || existing.deletedAt)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.CommentNotFound);

    await this.softDelete(id, true, tx);

    // An anonymised author (deleted account) has no XP left to take back.
    if (existing.authorId) {
      await this.xp.revokeBySource(existing.authorId, "Comment", [id], tx);
    }

    if (!tx) this.publishAdminRemoval(existing.targetType, existing.targetId);
    return {
      authorId: existing.authorId,
      text: existing.text,
      targetType: existing.targetType,
      targetId: existing.targetId,
    };
  }

  publishAdminRemoval(targetType: string, targetId: string): void {
    this.events.emitToCommentsThread(targetType, targetId, "comment-changed");
  }

  private async softDelete(
    id: string,
    byAdmin: boolean,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await (tx ?? this.prisma).comment.update({
      where: { id },
      data: { text: null, deletedAt: new Date(), deletedByAdmin: byAdmin },
    });
  }

  /** Upserts the viewer's reaction on a comment (a 2nd emote replaces the 1st). */
  async react(userId: string, commentId: string, emote: Emote): Promise<void> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: {
        id: true,
        deletedAt: true,
        authorId: true,
        targetType: true,
        targetId: true,
      },
    });
    if (!comment || comment.deletedAt)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.CommentNotFound);

    await this.ensureParticipationAllowed(
      userId,
      comment.targetType as WorkTargetType,
      comment.targetId,
    );

    if (comment.authorId) {
      await this.ensureInteractionNotBlocked(userId, comment.authorId);
    }

    const reaction = await this.prisma.commentReaction.upsert({
      where: { commentId_userId: { commentId, userId } },
      update: { emote },
      create: { commentId, userId, emote },
    });
    this.events.emitToCommentsThread(
      comment.targetType,
      comment.targetId,
      "comment-changed",
    );

    // Credited to the comment's author, never the reactor — and never at all
    // when they are one and the same, mirroring ReviewVote's self-vote
    // exclusion. No UP/DOWN distinction here (unlike ReviewVote).
    if (comment.authorId && comment.authorId !== userId) {
      await this.xp.award(
        comment.authorId,
        XpReason.COMMENT_REACTION_RECEIVED,
        reaction.id,
      );
    }

    await this.maybeNotifyReactionThreshold(commentId, comment.authorId);
  }

  async unreact(userId: string, commentId: string): Promise<void> {
    // Looked up before the delete so revokeBySource still has the id to
    // work with afterwards, and so the comment's target is known to notify
    // its thread even once the reaction row is gone.
    const existing = await this.prisma.commentReaction.findUnique({
      where: { commentId_userId: { commentId, userId } },
      select: {
        id: true,
        comment: { select: { targetType: true, targetId: true } },
      },
    });

    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: {
        deletedAt: true,
        targetType: true,
        targetId: true,
        authorId: true,
      },
    });
    if (!comment || comment.deletedAt)
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.CommentNotFound);
    await this.ensureParticipationAllowed(
      userId,
      comment.targetType as WorkTargetType,
      comment.targetId,
    );

    if (comment.authorId) {
      await this.ensureInteractionNotBlocked(userId, comment.authorId);
    }

    await this.prisma.commentReaction.deleteMany({
      where: { commentId, userId },
    });

    if (existing) {
      // Credited to the comment's author, not the reactor (see react()).
      if (comment.authorId) {
        await this.xp.revokeBySource(comment.authorId, "CommentReaction", [
          existing.id,
        ]);
      }

      this.events.emitToCommentsThread(
        existing.comment.targetType,
        existing.comment.targetId,
        "comment-changed",
      );
    }
  }

  /** A discussion is readable to everyone, but only a tracker can join it. */
  private async ensureParticipationAllowed(
    userId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<void> {
    let entry: unknown = null;

    switch (targetType) {
      case "MEDIA":
        entry = await this.prisma.mediaEntry.findUnique({
          where: { userId_mediaItemId: { userId, mediaItemId: targetId } },
          select: { id: true },
        });
        break;
      case "GAME":
        entry = await this.prisma.gameEntry.findUnique({
          where: { userId_gameItemId: { userId, gameItemId: targetId } },
          select: { id: true },
        });
        break;
      case "BOOK":
        entry = await this.prisma.bookEntry.findUnique({
          where: { userId_bookItemId: { userId, bookItemId: targetId } },
          select: { id: true },
        });
        break;
      case "MUSIC":
        entry = await this.prisma.musicEntry.findUnique({
          where: { userId_musicItemId: { userId, musicItemId: targetId } },
          select: { id: true },
        });
        break;

      case "SEASON": {
        const season = await this.prisma.season.findUnique({
          where: { id: targetId },
          select: { mediaItemId: true },
        });

        if (season) {
          entry = await this.prisma.mediaEntry.findUnique({
            where: {
              userId_mediaItemId: { userId, mediaItemId: season.mediaItemId },
            },
            select: { id: true },
          });
        }

        break;
      }

      case "EPISODE": {
        const episode = await this.prisma.episode.findUnique({
          where: { id: targetId },
          select: { season: { select: { mediaItemId: true } } },
        });

        if (episode) {
          entry = await this.prisma.mediaEntry.findUnique({
            where: {
              userId_mediaItemId: {
                userId,
                mediaItemId: episode.season.mediaItemId,
              },
            },
            select: { id: true },
          });
        }

        break;
      }
    }

    if (!entry) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.CommentParticipationRequiresLibrary,
      );
    }
  }

  private async ensureInteractionNotBlocked(
    actorId: string,
    otherUserId: string,
  ): Promise<void> {
    if (
      actorId !== otherUserId &&
      (await this.blocks.isBlockedEitherWay(actorId, otherUserId))
    ) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.CommentInteractionBlocked,
      );
    }
  }

  private async filterBlocked(
    viewerId: string,
    rows: CommentRow[],
  ): Promise<CommentRow[]> {
    const blockedIds = await this.blocks.blockedEitherWayIds(
      viewerId,
      rows.flatMap((row) => (row.author ? [row.author.id] : [])),
    );
    return rows.filter((row) => !row.author || !blockedIds.has(row.author.id));
  }

  private async loadReactions(
    viewerId: string,
    commentIds: string[],
  ): Promise<
    [Map<string, CommentReactionSummaryResponseDto[]>, Map<string, Emote>]
  > {
    if (commentIds.length === 0) return [new Map(), new Map()];

    const rows = await this.prisma.commentReaction.findMany({
      where: { commentId: { in: commentIds } },
      select: { commentId: true, userId: true, emote: true },
    });

    const counts = new Map<string, Map<Emote, number>>();
    const mine = new Map<string, Emote>();

    for (const r of rows) {
      if (r.userId === viewerId) mine.set(r.commentId, r.emote);
      const byEmote = counts.get(r.commentId) ?? new Map();
      byEmote.set(r.emote, (byEmote.get(r.emote) ?? 0) + 1);
      counts.set(r.commentId, byEmote);
    }

    const summaries = new Map<string, CommentReactionSummaryResponseDto[]>();

    for (const [commentId, byEmote] of counts) {
      summaries.set(
        commentId,
        [...byEmote.entries()].map(([emote, count]) => ({ emote, count })),
      );
    }

    return [summaries, mine];
  }

  private async toDto(
    row: CommentRow,
    reactionMap: Map<string, CommentReactionSummaryResponseDto[]>,
    myReactionMap: Map<string, Emote>,
    viewerId: string,
    xpMap: Map<string, number>,
    hideProgressionByUser: Map<string, boolean>,
  ): Promise<CommentResponseDto> {
    const masked = row.deletedAt
      ? false
      : this.isMasked(row.targetType as WorkTargetType, row.spoilerTag);

    return {
      id: row.id,
      targetType: row.targetType as WorkTargetType,
      targetId: row.targetId,
      parentId: row.parentId,
      text: row.deletedAt ? null : row.text,
      deleted: !!row.deletedAt,
      deletedByAdmin: row.deletedByAdmin,
      edited: row.editedAt !== null,
      spoilerTag: row.spoilerTag,
      masked,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      author: row.author
        ? withXp(
            anonymizeAuthor(
              toUserSummaryDto(row.author),
              viewerId,
              row.targetType,
              row.targetId,
            ),
            viewerId,
            xpMap,
            isGamificationEnabled(this.config),
            hideProgressionByUser,
          )
        : null,
      mentions: (row.mentions ?? []).flatMap(
        (mention): CommentMentionResponseDto[] =>
          mention.user
            ? [
                {
                  id: mention.user.id,
                  username: mention.user.username,
                  start: mention.start,
                },
              ]
            : [],
      ),
      reactions: reactionMap.get(row.id) ?? [],
      myReaction: myReactionMap.get(row.id) ?? null,
      // Both filled in by `list`, which is the only reader that has them.
      replies: [],
      replyCount: 0,
    };
  }

  /**
   * Whether a comment should render blurred right now: purely the author's
   * own spoiler tag (V2: no auto progression-based gate — the viewer is
   * trusted to have tagged it correctly). MUSIC is never masked (no
   * narrative to spoil), even if a row somehow carries the tag.
   */
  private isMasked(targetType: WorkTargetType, spoilerTag: boolean): boolean {
    return targetType !== "MUSIC" && spoilerTag;
  }

  /**
   * With Messages on, a work's discussion lives in its "Œuvres" tab:
   * writing in it reads it, and everyone else following it — who wrote or
   * was mentioned in it — sees it move.
   */
  private async followThread(
    authorId: string,
    targetType: WorkTargetType,
    targetId: string,
  ): Promise<void> {
    if (!isChatEnabled(this.config)) return;

    const lastReadAt = new Date();
    await this.prisma.commentThreadRead.upsert({
      where: {
        userId_targetType_targetId: { userId: authorId, targetType, targetId },
      },
      update: { lastReadAt },
      create: { userId: authorId, targetType, targetId, lastReadAt },
    });

    const [authors, mentioned] = await Promise.all([
      this.prisma.comment.findMany({
        where: { targetType, targetId, authorId: { not: null } },
        distinct: ["authorId"],
        select: { authorId: true },
      }),
      this.prisma.commentMention.findMany({
        where: { comment: { targetType, targetId } },
        distinct: ["userId"],
        select: { userId: true },
      }),
    ]);
    const followers = new Set([
      ...authors.flatMap((a) => (a.authorId ? [a.authorId] : [])),
      ...mentioned.map((m) => m.userId),
    ]);
    followers.delete(authorId);

    for (const userId of followers) {
      this.events.emitToUser(userId, RealtimeEvent.CHAT_WORK_ACTIVITY, {
        targetType,
        targetId,
      });
    }
  }

  private async notifyOnCreate(
    authorId: string,
    row: CommentRow,
    parent: { id: string; authorId: string | null } | null,
    mentionedUserIds: string[],
  ): Promise<void> {
    const notifiedIds = new Set<string>([authorId]);

    if (parent?.authorId && !notifiedIds.has(parent.authorId)) {
      if (await this.mayNotify(authorId, parent.authorId)) {
        await this.notify(parent.authorId, row, NotificationType.COMMENT_REPLY);
        notifiedIds.add(parent.authorId);
      }
    }

    for (const userId of mentionedUserIds) {
      if (notifiedIds.has(userId)) continue;

      if (await this.mayNotify(authorId, userId)) {
        await this.notify(userId, row, NotificationType.COMMENT_MENTION);
        notifiedIds.add(userId);
      }
    }
  }

  /**
   * Mentions are deliberate picker choices, not a parser for arbitrary text.
   * A recipient must still be a visible discussion participant when the
   * comment is submitted, which also neutralizes stale picker results.
   */
  private async resolveMentions(
    authorId: string,
    targetType: WorkTargetType,
    targetId: string,
    text: string,
    requestedMentions?: CommentMentionBody[],
  ): Promise<CommentMentionBody[]> {
    const requested = (requestedMentions ?? [])
      .slice(0, 5)
      .filter(
        (mention, index, all) =>
          mention.userId !== authorId &&
          all.findIndex((candidate) => candidate.start === mention.start) ===
            index,
      );
    if (requested.length === 0) return [];
    const ids = [...new Set(requested.map((mention) => mention.userId))];

    const candidates = await this.prisma.comment.findMany({
      where: {
        targetType,
        targetId,
        deletedAt: null,
        authorId: { in: ids },
      },
      distinct: ["authorId"],
      select: { authorId: true, author: { select: AUTHOR_SELECT } },
    });
    const byId = new Map(
      candidates
        .filter(
          (
            candidate,
          ): candidate is typeof candidate & {
            authorId: string;
            author: NonNullable<typeof candidate.author>;
          } => !!candidate.authorId && !!candidate.author,
        )
        .map((candidate) => [candidate.authorId, candidate.author]),
    );
    const resolved: CommentMentionBody[] = [];

    for (const mention of requested) {
      const user = byId.get(mention.userId);
      if (!user || user.profileAccess === ProfileAccess.GHOST) continue;

      if (!this.textContainsMentionAt(text, user.username, mention.start)) {
        continue;
      }

      const relation = await this.visibility.getRelation(authorId, {
        id: user.id,
        profileAccess: user.profileAccess,
      });
      if (!relation.blocking && !relation.blockedByTarget)
        resolved.push(mention);
    }

    return resolved;
  }

  private textContainsMentionAt(
    text: string,
    username: string,
    start: number,
  ): boolean {
    const token = `@${username}`;

    if (
      text.slice(start, start + token.length).toLowerCase() !==
      token.toLowerCase()
    ) {
      return false;
    }

    const before = start === 0 ? "" : text[start - 1];
    const after = text[start + token.length] ?? "";
    return !/[\w.@]/.test(before) && !/\w/.test(after);
  }

  /** A block in either direction neutralizes the notification. */
  private async mayNotify(
    actorId: string,
    recipientId: string,
  ): Promise<boolean> {
    return !(await this.blocks.isBlockedEitherWay(actorId, recipientId));
  }

  private async notify(
    recipientId: string,
    row: CommentRow,
    type:
      | typeof NotificationType.COMMENT_REPLY
      | typeof NotificationType.COMMENT_MENTION,
  ): Promise<void> {
    // Guard only — a freshly created comment always has its author attached
    // (the acting, authenticated user), so this never actually fires.
    if (!row.author) return;

    const work = await resolveWorkLink(
      this.prisma,
      row.targetType,
      row.targetId,
    );
    const masked = this.isMasked(
      row.targetType as WorkTargetType,
      row.spoilerTag,
    );

    await this.notifications.create({
      userId: recipientId,
      type,
      title: row.author.displayName,
      body: masked ? null : (row.text ?? "").slice(0, EXCERPT_LENGTH),
      url: work
        ? `${work.href}?comment=${row.id}&commentTarget=${row.targetType}:${row.targetId}`
        : null,
      dedupeKey: `${type.toLowerCase()}:${row.id}:${recipientId}`,
      actorId: row.author.id,
      data: {
        actorUsername: row.author.username,
        actorDisplayName: row.author.displayName,
        workTitle: work?.title ?? null,
      },
      // Replies stay one level deep: answering a reply answers its thread.
      pushActions: (copy) => [
        {
          action: NotificationAction.COMMENT_REPLY,
          label: copy.pushActions.reply,
          replyHint: copy.pushActions.replyHint,
          target: {
            targetType: row.targetType,
            targetId: row.targetId,
            parentId: row.parentId ?? row.id,
          },
        },
      ],
    });
  }

  private async maybeNotifyReactionThreshold(
    commentId: string,
    authorId: string | null,
  ): Promise<void> {
    // A deleted author can't receive notifications.
    if (!authorId) return;

    const count = await this.prisma.commentReaction.count({
      where: { commentId },
    });
    if (count !== COMMENT_REACTION_NOTIFY_THRESHOLD) return;

    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { targetType: true, targetId: true },
    });
    if (!comment) return;

    const work = await resolveWorkLink(
      this.prisma,
      comment.targetType,
      comment.targetId,
    );

    const copy = (await this.notifications.copyFor(authorId)).commentReactions;

    await this.notifications.create({
      userId: authorId,
      type: NotificationType.COMMENT_REACTIONS,
      title: copy.title,
      body: copy.body(COMMENT_REACTION_NOTIFY_THRESHOLD),
      url: work
        ? `${work.href}?comment=${commentId}&commentTarget=${comment.targetType}:${comment.targetId}`
        : null,
      dedupeKey: `reactions:${commentId}:${COMMENT_REACTION_NOTIFY_THRESHOLD}`,
      data: {
        count: COMMENT_REACTION_NOTIFY_THRESHOLD,
        workTitle: work?.title ?? null,
      },
    });
  }
}
