import type {
  ConversationReadOnlyReason,
  MessageGoneAttachment,
  MessageQuoteAttachment,
  MessageWorkKind,
  PickDomain,
  SagaDomain,
  SagaStep,
  WatchOfferKind,
} from "@loomkeep/shared/contracts";
import type {
  Emote,
  ListKind,
  ListVisibility,
  WorkTargetType,
} from "@loomkeep/shared/enums";
import { CommentReactionSummaryResponseDto } from "../../comments/dto/comment-reaction-summary-response.dto";
import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";
import { ReviewTargetSummaryResponseDto } from "../../reviews/dto/review-target-summary-response.dto";

/** A work card in a message, as it was when the message was sent. */
export class MessageWorkResponseDto {
  kind!: MessageWorkKind;
  title!: string;
  imageUrl!: string | null;

  /** Client route to the work's page. */
  href!: string;
  year!: number | null;

  /** The viewer already tracks the work: the card offers no "Add". */
  inLibrary!: boolean;

  /**
   * The work was deleted from the instance since the card was sent: it keeps
   * its title and poster, with no link and no "Add". Absent on a card being
   * composed.
   */
  removed?: boolean;

  /**
   * The rating its sender gave it, when the viewer may see their review of it.
   * Null otherwise, absent on a card being composed.
   */
  senderRating?: number | null;
}

/** A work shared in a conversation, for its gallery: the latest card of it. */
export class ConversationWorkResponseDto extends MessageWorkResponseDto {
  messageId!: string;
  sharedAt!: string;

  /** Shared by the viewer. */
  mine!: boolean;
}

/** A review attached with `/review`: always its author's, read as it is now. */
export class MessageReviewResponseDto {
  /** Anchors "Lire la critique entière" on the work's page (`#review-<id>`). */
  id!: string;
  rating!: number;
  text!: string | null;

  /** Tagged as a spoiler by its author: the card hides its text until revealed. */
  spoiler!: boolean;

  /** The reviewed work; a season or an episode adds its numbers. */
  target!: ReviewTargetSummaryResponseDto | null;
}

/** A work on a list's card. */
export class MessageListWorkResponseDto {
  title!: string;
  imageUrl!: string | null;
}

/** A list attached with `/list`, read as it is now. */
export class MessageListResponseDto {
  id!: string;
  title!: string;
  kind!: ListKind;
  visibility!: ListVisibility;
  itemCount!: number;

  /** Its first works, in the list's order (`MESSAGE_LIST_WORKS` at most). */
  works!: MessageListWorkResponseDto[];

  /** The list's owner. */
  ownerName!: string;

  /** The list is the viewer's own. */
  mine!: boolean;
  updatedAt!: string;
}

/** A `/poll` option: text, or a work shown with its poster. */
export class MessagePollOptionResponseDto {
  id!: string;
  text!: string;

  /** The work's page, for an option that's a work. */
  href!: string | null;
  imageUrl!: string | null;
  voters!: UserSummaryResponseDto[];
}

/** A `/poll`: votes stay open, a member changes theirs by voting again. */
export class MessagePollResponseDto {
  question!: string;
  options!: MessagePollOptionResponseDto[];

  /** The option the viewer voted for. */
  myVote!: string | null;
}

/** A saga shared with `/saga`; its card is read from `GET /chat/messages/:id/saga`. */
export class MessageSagaRefResponseDto {
  domain!: SagaDomain;

  /** `TMDB:10194`, `IGDB:18` or an Open Library series id. */
  key!: string;
}

/** What a `/pick` drew from; the work drawn is the message's first card. */
export class MessagePickResponseDto {
  domain!: PickDomain;

  /** Only from the works every member has in their own pile. */
  shared!: boolean;

  /** How many works the draw was among. */
  count!: number;
}

export class PickReelWorkResponseDto {
  title!: string;
  imageUrl!: string | null;
}

export class PickResultResponseDto {
  /** Null when there's nothing to draw from. */
  work!: MessageWorkResponseDto | null;

  /** A few other works of the same pile, rolled through before `work` shows. */
  reel!: PickReelWorkResponseDto[];

  /** Works in the author's own pile. */
  mine!: number;

  /**
   * Works every member has in their pile; 0 also when a member doesn't let
   * the author see their library in this domain.
   */
  shared!: number;
}

export class MessageSagaWorkResponseDto {
  title!: string;
  imageUrl!: string | null;
  href!: string | null;
  upcoming!: boolean;
}

export class MessageSagaMemberResponseDto {
  user!: UserSummaryResponseDto;
  mine!: boolean;
  steps!: SagaStep[];
}

/** `GET /chat/messages/:id/saga`: the saga with each member's progress. */
export class MessageSagaResponseDto {
  domain!: SagaDomain;
  title!: string;

  /** In viewing (or reading, release) order. */
  works!: MessageSagaWorkResponseDto[];

  /**
   * One row per member whose library in this domain the viewer may see, the
   * viewer first; `steps` follows `works`.
   */
  members!: MessageSagaMemberResponseDto[];
}

export class WatchOfferProviderResponseDto {
  id!: number;
  name!: string;
  logoUrl!: string | null;
}

export class MessageWhereOfferResponseDto {
  provider!: WatchOfferProviderResponseDto;
  kind!: WatchOfferKind;
  members!: UserSummaryResponseDto[];
}

/** `GET /chat/messages/:id/where`: who can watch the work, and where. */
export class MessageWhereResponseDto {
  /** The viewer's region the offers are for ("FR"). */
  region!: string;

  /** Platforms a member has first, then the rest by kind. */
  offers!: MessageWhereOfferResponseDto[];

  /** JustWatch's page for the region, which the offers come from. */
  link!: string | null;
}

/** The message a reply quotes, as it reads now. */
export class MessageQuoteResponseDto {
  id!: string;

  /** The quoted message was written by the viewer. */
  mine!: boolean;
  deleted!: boolean;

  /** Sent with `/spoiler`: nothing of it is quoted. */
  spoiler!: boolean;

  /** Restricted markdown. Null once deleted, masked, or for a card alone. */
  text!: string | null;
  attachment!: MessageQuoteAttachment | null;

  /** The work's title or the poll's question. */
  title!: string | null;

  /** The work's poster. */
  imageUrl!: string | null;
}

export class MessageResponseDto {
  id!: string;
  conversationId!: string;

  /** Null once the author's account is deleted. */
  authorId!: string | null;

  /** Written by the viewer. */
  mine!: boolean;

  /**
   * Restricted markdown, rendered by the web. Null once deleted, and for a
   * message that only carries a work.
   */
  text!: string | null;

  /** Sent with `/spoiler`: the whole message stays masked until revealed. */
  spoiler!: boolean;
  edited!: boolean;
  deleted!: boolean;

  /** Taken down by moderation rather than by its author. */
  deletedByAdmin!: boolean;
  reactions!: CommentReactionSummaryResponseDto[];
  myReaction!: Emote | null;

  /** The attached work first, then the work links found in the text. */
  works!: MessageWorkResponseDto[];

  /** Attached with `/review`. */
  review!: MessageReviewResponseDto | null;

  /** Attached with `/list`. */
  list!: MessageListResponseDto | null;
  gone!: MessageGoneAttachment | null;
  poll!: MessagePollResponseDto | null;
  saga!: MessageSagaRefResponseDto | null;
  pick!: MessagePickResponseDto | null;

  /**
   * `/where`: where the first card's work can be watched, read from
   * `GET /chat/messages/:id/where`.
   */
  where!: boolean;

  /** Pinned in the conversation, by either member. */
  pinned!: boolean;

  /** Copied from another conversation by "Transférer". */
  forwarded!: boolean;

  /** The message this one answers. */
  replyTo!: MessageQuoteResponseDto | null;
  createdAt!: string;
  updatedAt!: string;
}

export class ConversationResponseDto {
  id!: string;

  /** The other member; null once their account is deleted. */
  peer!: UserSummaryResponseDto | null;
  readOnly!: ConversationReadOnlyReason | null;

  /**
   * Whether the other member has the app open. Null when either of the two
   * hides their presence: the setting is reciprocal.
   */
  peerOnline!: boolean | null;

  /**
   * Up to when the other member has read, for the "Vu" under the viewer's
   * last message. Null when either of the two hides read receipts.
   */
  peerLastReadAt!: string | null;
  lastMessage!: MessageResponseDto | null;

  /** Messages from the other member sent after the viewer last read. */
  unread!: number;

  /** Up to when the viewer has read: where the "new" line goes. */
  lastReadAt!: string;
  muted!: boolean;

  /** Pinned atop the viewer's list. */
  pinned!: boolean;
  lastMessageAt!: string;
}

/** `GET /chat/unread`: what the Messages launcher shows. Muted conversations and discussions don't count. */
export class ChatUnreadResponseDto {
  count!: number;

  /** Unread in the works' discussions of the "Œuvres" tab. */
  works!: number;
}

export class WorkThreadLastCommentResponseDto {
  authorName!: string | null;
  mine!: boolean;
  text!: string | null;
}

/**
 * A work's discussion in Messages' "Œuvres" tab: one the viewer wrote in or
 * was mentioned in. The comments themselves keep their own API.
 */
export class WorkThreadResponseDto {
  targetType!: WorkTargetType;
  targetId!: string;

  /** The work's title; a season or an episode adds its numbers. */
  title!: string;
  kind!: MessageWorkKind | null;
  seasonNumber!: number | null;
  episodeNumber!: number | null;
  imageUrl!: string | null;

  /** The work's page: a season's or an episode's leads to its series. */
  href!: string | null;
  unread!: number;

  /**
   * Up to when the viewer has read: where the "new" line goes. Null for a
   * discussion they never took part in.
   */
  lastReadAt!: string | null;

  /** Muted: its unread still shows on it, but counts nowhere else. */
  muted!: boolean;

  /** Pinned atop the viewer's "Œuvres" tab. */
  pinned!: boolean;

  /** Writing needs the work in the library (comments' own rule). */
  canParticipate!: boolean;
  lastActivityAt!: string;
  lastComment!: WorkThreadLastCommentResponseDto | null;
}

export class RecommendWorkResultResponseDto {
  sent!: number;
}
