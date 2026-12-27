import type { WorkDomain } from "../catalog/work-domains";
import type { MediaType } from "../enums";

/** Max length of a message's text (frontend + backend DTO). */
export const MESSAGE_TEXT_MAX_LENGTH = 2000;

/**
 * Why a conversation stays readable but can't be written to anymore:
 * - `unfollowed`: the two members no longer follow each other;
 * - `blocked`: the viewer blocked the other member (who, blocked, no longer
 *   sees the conversation at all);
 * - `deleted`: the other member's account is gone, with its messages' text.
 */
export type ConversationReadOnlyReason = "unfollowed" | "blocked" | "deleted";

/** Labels a work card: a media's own type, otherwise its domain. */
export type MessageWorkKind = MediaType | "GAME" | "BOOK" | "MUSIC" | "PODCAST";

/** Cards a message's links turn into, at most. */
export const MAX_LINKED_WORKS = 3;
/** Links looked at, at most: each unknown one costs a catalogue call. */
export const MAX_SCANNED_LINKS = 10;

/** Works a list's card shows, at most. */
export const MESSAGE_LIST_WORKS = 5;

/**
 * What a message carried and can't show anymore: a review deleted since, or a
 * list deleted or no longer visible to the viewer.
 */
export type MessageGoneAttachment = "review" | "list";

/** Options a `/poll` has, at least and at most. */
export const POLL_OPTIONS_MIN = 2;
export const POLL_OPTIONS_MAX = 5;
export const POLL_QUESTION_MAX_LENGTH = 200;
export const POLL_OPTION_MAX_LENGTH = 80;

/** Domains `/saga` shares a saga of. */
export const SAGA_DOMAINS = [
  "MEDIA",
  "GAMES",
  "BOOKS",
] as const satisfies WorkDomain[];
export type SagaDomain = (typeof SAGA_DOMAINS)[number];

/** Domains `/pick` draws in: the ones with a pile. */
export type PickDomain = WorkDomain;

/** Where someone stands in a work of a saga. */
export type SagaStep = "done" | "active" | "none";

/** How a platform offers a work. */
export type WatchOfferKind = "flatrate" | "free" | "ads" | "rent" | "buy";

/** Shortest query `GET /chat/conversations/:id/search` looks for. */
export const CHAT_SEARCH_MIN_LENGTH = 2;

/** Most results a search in a conversation or a discussion gives. */
export const CHAT_SEARCH_LIMIT = 40;

/** Max friends one recommendation goes to. */
export const RECOMMEND_MAX_FRIENDS = 20;

/** What a quoted message carried besides its text. */
export type MessageQuoteAttachment =
  "work" | "poll" | "review" | "list" | "saga";
