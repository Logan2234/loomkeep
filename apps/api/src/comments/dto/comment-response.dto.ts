import type { Emote, WorkTargetType } from "@loomkeep/shared/enums";
import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";
import { CommentMentionResponseDto } from "./comment-mention-response.dto";
import { CommentReactionSummaryResponseDto } from "./comment-reaction-summary-response.dto";

/** A comment or one of its (single-level) replies. */
export class CommentResponseDto {
  id!: string;
  targetType!: WorkTargetType;
  targetId!: string;

  /** Null for a top-level comment, the parent's id for a reply. */
  parentId!: string | null;

  /** Null once deleted — the client renders a tombstone instead. */
  text!: string | null;
  deleted!: boolean;

  /** Whether the tombstone came from an admin takedown rather than the author. */
  deletedByAdmin!: boolean;
  edited!: boolean;

  /** Raw author-set tag, for prefilling the edit form. */
  spoilerTag!: boolean;

  /**
   * Whether this comment should render blurred for the viewer right now —
   * purely `spoilerTag` (MUSIC is always false). Recomputed per read, never
   * stored.
   */
  masked!: boolean;
  createdAt!: string;
  updatedAt!: string;

  /** Null once the author's account has been deleted — content stays, identity doesn't. */
  author!: UserSummaryResponseDto | null;

  /** Explicit picker selections only; raw @text remains ordinary text. */
  mentions!: CommentMentionResponseDto[];
  reactions!: CommentReactionSummaryResponseDto[];

  /** The viewer's own active reaction, or null. */
  myReaction!: Emote | null;

  /**
   * Only populated on top-level comments, and capped: the most recent few
   * replies (oldest-first, conversation order), not the whole thread. Fetch
   * the rest through `GET /comments/{id}/replies`.
   */
  replies!: CommentResponseDto[];

  /**
   * Total replies this comment has, so the client knows how many `replies`
   * leaves out. Always 0 on a reply.
   */
  replyCount!: number;
}
