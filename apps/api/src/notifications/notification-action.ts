import { DAY_MS } from "../common/date.util";
import { readToken, signToken } from "../common/signed-token.util";

/** What a button on an Android notification can do without opening the app (MOB-17). */
export const NotificationAction = {
  CHAT_REPLY: "chat.reply",
  CHAT_READ: "chat.read",
  FOLLOW_ACCEPT: "follow.accept",
  FOLLOW_REJECT: "follow.reject",
  FOLLOW_BACK: "follow.back",
  COMMENT_REPLY: "comment.reply",
  PLAN_WORK: "work.plan",
  MARK_READ: "notification.read",
  /** A sample's button (Admin › Communications): reaches the API, does nothing. */
  TEST: "test",
  /** The same, refused by the API: shows how a notification reports a failure. */
  TEST_FAILURE: "test.failure",
} as const;

export type NotificationAction =
  (typeof NotificationAction)[keyof typeof NotificationAction];

/** A button, before its token is minted for one device. */
export interface PushAction {
  action: NotificationAction;
  label: string;
  /** What the action applies to: ids, a username… */
  target: Record<string, string>;
  /** Present for a direct reply: the hint shown in the reply field. */
  replyHint?: string;
}

export interface ActionClaims {
  action: NotificationAction;
  target: Record<string, string>;
  /** The push subscription it was minted for: deleting it revokes the token. */
  subscriptionId: string;
  /** The bell entry the push announced, marked read once the action is done. */
  notificationId?: string;
  expiresAt: number;
}

const TOKEN_LIFETIME_MS = 7 * DAY_MS;

/**
 * A token carrying one action on one target, for one device: the button
 * sends it back to `POST /notifications/actions`, which needs no session.
 */
export function signAction(
  claims: Omit<ActionClaims, "expiresAt">,
  now = Date.now(),
): string {
  return signToken(
    { ...claims, expiresAt: now + TOKEN_LIFETIME_MS },
    "notification-action",
  );
}

/** The token's claims, or null when it was tampered with or has expired. */
export function verifyAction(
  token: string,
  now = Date.now(),
): ActionClaims | null {
  const claims = readToken<ActionClaims>(token, "notification-action");
  return claims && claims.expiresAt > now ? claims : null;
}
