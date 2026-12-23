import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  CHAT_SEARCH_MIN_LENGTH,
  RealtimeEvent,
  type PagedResult,
} from "@loomkeep/shared/contracts";
import {
  XpReason,
  type Emote,
  type WorkTargetType,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { AppException } from "../common/app.exception";
import {
  DEFAULT_PAGE_SIZE,
  parsePageQuery,
  toPagedResult,
  type ParsedPage,
} from "../common/pagination.util";
import { EventsGateway } from "../events/events.gateway";
import { AchievementService } from "../gamification/achievements/achievement.service";
import { resolveWorkHref, workTargetExists } from "../work/work-href.util";

import { ACHIEVEMENT_KEYS_ON_COMMENT_POSTED } from "../gamification/achievements/triggers";
import { fetchXpByUser, withXp } from "../gamification/xp-lookup.util";
import { isCommentWorthXp } from "../gamification/xp-rules";
import { XpService } from "../gamification/xp.service";
import { isGamificationEnabled } from "../instance-settings/gamification.config";
import { PrismaService } from "../prisma/prisma.service";
import { BlockService } from "../social/block.service";
import { anonymizeAuthor } from "../social/pseudonym.util";
import { toUserSummaryDto } from "../users/avatar.util";
import { ownedWorks } from "../work/owned-works.queries";
import type { WorkTargetRef } from "../work/work-summary.queries";
import { isMasked } from "./comment-mask.util";
import { CommentMentionService } from "./comment-mention.service";
import { CommentNotifierService } from "./comment-notifier.service";
import {
  COMMENT_EXCERPT_LENGTH,
  COMMENT_INCLUDE,
  type CommentRow,
} from "./comment.queries";
import type { AdminUserCommentResponseDto } from "./dto/admin-user-comment-response.dto";
import type { CommentMentionResponseDto } from "./dto/comment-mention-response.dto";
import type { CommentResponseDto } from "./dto/comment-response.dto";
import type { CreateCommentBody } from "./dto/create-comment.dto";
import type { UpdateCommentBody } from "./dto/update-comment.dto";
import {
  summarizeReactions,
  type ReactionSummary,
} from "./reaction-summary.util";

// Alias kept only so CommentController's existing import still resolves —
// the page size itself is now the shared one from pagination.util.
export { DEFAULT_PAGE_SIZE as COMMENT_PAGE_SIZE } from "../common/pagination.util";

/**
 * How many replies a top-level comment carries inline in a list page. A
 * thread has no cap on replies, so embedding all of them made one popular
 * comment able to grow the response without bound — the rest now comes from
 * `listReplies` on demand.
 */
export const REPLY_PREVIEW_LIMIT = 3;
const COMMENT_SEARCH_LIMIT = 20;

@Injectable()
export class CommentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly xp: XpService,
    private readonly config: ConfigService,
    private readonly achievements: AchievementService,
    private readonly blocks: BlockService,
    private readonly events: EventsGateway,
    private readonly mentions: CommentMentionService,
    private readonly notifier: CommentNotifierService,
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
    const rows = await this.prisma.comment.findMany({
      where: { targetType, targetId, parentId: null },
      // Newest first (YouTube-style) — a fresh comment is visible right away
      // instead of requiring "load more" clicks through the whole history.
      // Replies stay oldest-first (conversation order) — see below.
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: take + 1,
      include: {
        ...COMMENT_INCLUDE,
        // Negative take against an ascending order = the *last* N rows, still
        // returned oldest-first, so the preview reads as the tail of the
        // conversation without a second sort here.
        replies: {
          where: { deletedAt: null },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: -REPLY_PREVIEW_LIMIT,
          include: COMMENT_INCLUDE,
        },
        _count: { select: { replies: { where: { deletedAt: null } } } },
      },
    });

    const { items: pageRows, hasMore } = toPagedResult(rows, limit);
    const visible = await this.filterBlocked(viewerId, pageRows);

    const previewRows = visible.flatMap((c) => c.replies);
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
          c.replies.filter((r) => visibleReplyIds.has(r.id)).map(toDtoWithMask),
        );
        // Not block-filtered, unlike `replies` above: that would mean running
        // every reply of every comment through block lookups just to subtract
        // the few a block hides. The count can therefore read one or two high
        // for a viewer with blocks — the reply list itself stays correct.
        dto.replyCount = c._count.replies;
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

    const rows = await this.prisma.comment.findMany({
      where: {
        targetType,
        targetId,
        deletedAt: null,
        text: { contains: needle, mode: "insensitive" },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: COMMENT_SEARCH_LIMIT,
      include: COMMENT_INCLUDE,
    });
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
    const rows = await this.prisma.comment.findMany({
      where: { parentId, deletedAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: take + 1,
      include: COMMENT_INCLUDE,
    });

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
    const [reactions, xpMap] = await Promise.all([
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
      this.toDto(row, reactions, viewerId, xpMap, hideProgressionByUser);
  }

  /** Total comment count (top-level + replies, deleted excluded) for a target. */
  async count(targetType: WorkTargetType, targetId: string): Promise<number> {
    return this.prisma.comment.count({
      where: { targetType, targetId, deletedAt: null },
    });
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
        excerpt: (r.text ?? "").slice(0, COMMENT_EXCERPT_LENGTH),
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
    const mentions = await this.mentions.resolveMentions(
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
      include: COMMENT_INCLUDE,
    });

    await this.notifier.notifyOnCreate(
      authorId,
      row,
      parent,
      mentions.map((mention) => mention.userId),
    );
    this.events.emitToCommentsThread(targetType, targetId, "comment-changed");
    await this.notifier.followThread(authorId, targetType, targetId);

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

    const [reactions, xpMap] = await Promise.all([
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
      reactions,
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
    const mentions = await this.mentions.resolveMentions(
      authorId,
      existing.targetType,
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
      include: COMMENT_INCLUDE,
    });
    this.events.emitToCommentsThread(
      existing.targetType,
      existing.targetId,
      "comment-changed",
    );

    const [reactions, xpMap] = await Promise.all([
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
      reactions,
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
      comment.targetType,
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

    await this.notifier.maybeNotifyReactionThreshold(
      commentId,
      comment.authorId,
    );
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
      comment.targetType,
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
    const work = await this.libraryWork({ targetType, targetId });
    const owned = work && (await ownedWorks(this.prisma, userId, [work]));

    if (!owned?.size) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.CommentParticipationRequiresLibrary,
      );
    }
  }

  /** The work a library would hold for this target: a season's or an episode's series. */
  private async libraryWork(
    target: WorkTargetRef,
  ): Promise<WorkTargetRef | null> {
    if (target.targetType !== "SEASON" && target.targetType !== "EPISODE") {
      return target;
    }

    const season = await this.prisma.season.findFirst({
      where:
        target.targetType === "SEASON"
          ? { id: target.targetId }
          : { episodes: { some: { id: target.targetId } } },
      select: { mediaItemId: true },
    });
    return season && { targetType: "MEDIA", targetId: season.mediaItemId };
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

  private async filterBlocked<T extends CommentRow>(
    viewerId: string,
    rows: T[],
  ): Promise<T[]> {
    const blockedIds = await this.blocks.blockedEitherWayIds(
      viewerId,
      rows.flatMap((row) => (row.author ? [row.author.id] : [])),
    );
    return rows.filter((row) => !row.author || !blockedIds.has(row.author.id));
  }

  private async loadReactions(
    viewerId: string,
    commentIds: string[],
  ): Promise<Map<string, ReactionSummary>> {
    if (commentIds.length === 0) return new Map();

    const rows = await this.prisma.commentReaction.findMany({
      where: { commentId: { in: commentIds } },
      select: { commentId: true, userId: true, emote: true },
    });

    return new Map(
      [...Map.groupBy(rows, (row) => row.commentId)].map(([id, own]) => [
        id,
        summarizeReactions(own, viewerId),
      ]),
    );
  }

  private async toDto(
    row: CommentRow,
    reactions: Map<string, ReactionSummary>,
    viewerId: string,
    xpMap: Map<string, number>,
    hideProgressionByUser: Map<string, boolean>,
  ): Promise<CommentResponseDto> {
    const masked = row.deletedAt
      ? false
      : isMasked(row.targetType, row.spoilerTag);

    return {
      id: row.id,
      targetType: row.targetType,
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
      mentions: row.mentions.flatMap((mention): CommentMentionResponseDto[] =>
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
      reactions: reactions.get(row.id)?.reactions ?? [],
      myReaction: reactions.get(row.id)?.myReaction ?? null,
      // Both filled in by `list`, which is the only reader that has them.
      replies: [],
      replyCount: 0,
    };
  }
}
