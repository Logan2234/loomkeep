import type {
  CommentDto,
  ConversationDto,
  MessageDto,
  UserSummaryDto,
  WorkThreadDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { chatPreview } from "#lib/chat/chat-markdown.js";
import { localDayKey } from "#lib/gamification/xp-history.js";
import { m } from "#lib/paraglide/messages.js";
import { isUiV2 } from "#lib/shell/ui-version.js";
import { formatDate, formatTime } from "#lib/ui/format.js";
import { type MessageWorkKind } from "@loomkeep/shared/contracts";
import { episodeCode } from "@loomkeep/shared/rules";
import { matchingTitle } from "./attachments";
import { typingInField } from "./MarkdownField.svelte";

export function conversationName(conversation: ConversationDto): string {
  return conversation.peer?.displayName ?? m.chat_deleted_account();
}

/** The conversations whose friend's name contains what was typed. */
export function matchingConversations(
  conversations: ConversationDto[],
  search: string,
): ConversationDto[] {
  const needle = search.trim().toLowerCase();
  return conversations.filter((conversation) =>
    (conversation.peer?.displayName ?? "").toLowerCase().includes(needle),
  );
}

/** The discussions whose work matches the search field. */
export function matchingWorkThreads(
  threads: WorkThreadDto[],
  search: string,
): WorkThreadDto[] {
  return threads.filter((thread) => matchingTitle(thread.title, search));
}

/** A search result, from a conversation or a work's discussion. */
export interface SearchHit {
  id: string;
  who: string;
  /** Whose picture goes beside it; null once the account is gone. */
  author: Pick<UserSummaryDto, "username" | "avatarUrl"> | null;
  createdAt: string;
  text: string;
}

export function messageHit(
  message: MessageDto,
  peer: SearchHit["author"],
  peerName: string,
): SearchHit {
  return {
    id: message.id,
    who: message.mine ? m.common_you() : peerName,
    author: message.mine ? auth.user : peer,
    createdAt: message.createdAt,
    text: message.spoiler
      ? m.chat_spoiler_reveal()
      : chatPreview(message.text ?? ""),
  };
}

export function commentHit(comment: CommentDto): SearchHit {
  return {
    id: comment.id,
    who: comment.author?.displayName ?? m.chat_deleted_account(),
    author: comment.author,
    createdAt: comment.createdAt,
    text: comment.masked ? m.chat_work_spoiler() : (comment.text ?? ""),
  };
}

const BEFORE_MATCH = 40;

/**
 * A result's text around what was searched, cut in three so that the match
 * stands out. The match is null where the text doesn't hold it: a spoiler, or
 * words the formatting hid.
 */
export function aroundMatch(
  text: string,
  query: string,
): { before: string; match: string | null; after: string } {
  const at = text.toLowerCase().indexOf(query.toLowerCase());
  if (!query || at < 0) return { before: text, match: null, after: "" };
  const from = at > BEFORE_MATCH ? at - BEFORE_MATCH : 0;
  return {
    before: (from > 0 ? "…" : "") + text.slice(from, at),
    match: text.slice(at, at + query.length),
    after: text.slice(at + query.length),
  };
}

/** The last line, as a conversation list shows it. */
export function conversationPreview(conversation: ConversationDto): string {
  const last = conversation.lastMessage;
  if (!last) return m.chat_new_conversation();

  const text = last.deleted
    ? last.deletedByAdmin
      ? m.chat_message_removed_by_admin()
      : m.chat_message_deleted()
    : last.spoiler
      ? m.chat_spoiler_reveal()
      : last.text
        ? chatPreview(last.text)
        : last.review
          ? m.chat_review_preview({ title: last.review.target?.title ?? "" })
          : last.list
            ? m.chat_list_preview({ title: last.list.title })
            : last.poll
              ? m.chat_poll_preview({ question: last.poll.question })
              : last.saga
                ? m.chat_saga_preview()
                : (last.works[0]?.title ?? "");

  return last.mine && !last.deleted ? m.chat_preview_mine({ text }) : text;
}

const KIND_LABELS: Record<MessageWorkKind, () => string> = {
  MOVIE: m.media_movie,
  SERIES: m.media_series,
  ANIME: m.media_anime,
  GAME: m.game_type,
  BOOK: m.common_Book,
  MUSIC: m.music_album,
  PODCAST: m.podcast_kind,
};

export function workKindLabel(kind: MessageWorkKind): string {
  return KIND_LABELS[kind]();
}

/** Today's activity by its time, older one by its day. */
function listTime(at: string): string {
  return localDayKey(new Date(at)) === localDayKey(new Date())
    ? formatTime(at)
    : formatDate(
        at,
        isUiV2()
          ? { day: "numeric", month: "short" }
          : { day: "2-digit", month: "2-digit" },
      );
}

export function conversationTime(conversation: ConversationDto): string {
  return listTime(
    conversation.lastMessage?.createdAt ?? conversation.lastMessageAt,
  );
}

export function workThreadTime(thread: WorkThreadDto): string {
  return listTime(thread.lastActivityAt);
}

/** "Saison 2", then "S02E05" or the V2's "Saison 2, épisode 5", for a season's or an episode's discussion. */
export function workThreadContext(thread: WorkThreadDto): string | null {
  if (thread.seasonNumber === null) return null;

  if (thread.episodeNumber === null) {
    return `${m.common_season()} ${thread.seasonNumber}`;
  }

  return isUiV2()
    ? m.media_episode_place({
        season: thread.seasonNumber,
        episode: thread.episodeNumber,
      })
    : episodeCode(thread.seasonNumber, thread.episodeNumber);
}

/** The discussion's last comment, as the "Œuvres" list shows it. */
export function workThreadPreview(thread: WorkThreadDto): string {
  const last = thread.lastComment;
  if (!last) return "";

  const text =
    last.text === null ? m.chat_work_spoiler() : chatPreview(last.text);
  if (last.mine) return m.chat_preview_mine({ text });
  return last.authorName
    ? m.chat_work_preview({ name: last.authorName, text })
    : text;
}

/**
 * What a conversation adds to the totals (launcher, tab dot): nothing once
 * muted. Its own badge still shows its count, dimmed (see `badgeTone`).
 */
export function shownUnread(conversation: ConversationDto): number {
  return conversation.muted ? 0 : conversation.unread;
}

/** An unread badge's colours: amber, or quiet once muted. */
export function badgeTone(muted: boolean): string {
  return muted ? "bg-surface-2 text-dim" : "bg-accent text-accent-fg";
}

/**
 * Alt+↑ / Alt+↓: the conversation above or below in the list, from the open
 * one (or the first, when none is open). Null past either end.
 */
export function neighbourConversation(
  conversations: ConversationDto[],
  currentId: string | null,
  step: 1 | -1,
): string | null {
  if (conversations.length === 0) return null;
  const index = conversations.findIndex((c) => c.id === currentId);
  if (index === -1) return conversations[0].id;
  return conversations[index + step]?.id ?? null;
}

/**
 * Whether Messages' shortcuts apply: with the focus inside it, or nowhere
 * that types — a read-only conversation has no field to keep it.
 */
export function shortcutsReach(root: Element | null | undefined): boolean {
  const active = document.activeElement;

  if (!active || active === document.body || root?.contains(active)) {
    return true;
  }

  const typing =
    active instanceof HTMLElement &&
    (active.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName));
  return !typing;
}

/**
 * Whether Escape is Messages' to take: no menu or other dialog open on the
 * page, and no text being typed (Escape there clears or cancels first).
 */
export function escapeReaches(root: Element | null | undefined): boolean {
  const open = document.querySelector(
    '[aria-haspopup][aria-expanded="true"], [role="dialog"][aria-modal="true"]',
  );
  if (open) return false;
  const active = document.activeElement;
  const typed =
    active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
      ? active.value !== ""
      : typingInField(active);

  if (typed) return false;

  return shortcutsReach(root);
}

/** Alt+↑ / Alt+↓ in the "Œuvres" tab: the discussion above or below. */
export function neighbourWork(
  threads: WorkThreadDto[],
  current: { targetType: string; targetId: string } | null,
  step: 1 | -1,
): WorkThreadDto | null {
  if (threads.length === 0) return null;
  const index = threads.findIndex(
    (t) =>
      t.targetType === current?.targetType && t.targetId === current?.targetId,
  );
  if (index === -1) return threads[0];
  return threads[index + step] ?? null;
}

/** The step Alt+↑ / Alt+↓ asks for, or null for any other key. */
export function conversationStep(event: KeyboardEvent): 1 | -1 | null {
  if (!event.altKey || event.ctrlKey || event.metaKey) return null;
  if (event.key === "ArrowDown") return 1;
  if (event.key === "ArrowUp") return -1;
  return null;
}
