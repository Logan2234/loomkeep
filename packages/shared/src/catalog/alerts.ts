export type AlertChannel = "push" | "email";

/**
 * How an alert reaches someone on one channel:
 * - `always`: sent whenever it happens, with no setting;
 * - `on` / `off`: a per-account setting, and its default for a new account;
 * - `cadence`: follows the episode digest's own cadence (`notifyEmail` /
 *   `notifyPush`);
 * - `opt-in`: follows a dedicated switch (`notifyNewsletter`).
 * A channel left out never carries the alert.
 */
export type AlertRule = "always" | "on" | "off" | "cadence" | "opt-in";

export const AlertGroup = {
  ACTIVITY: "activity",
  RELEASES: "releases",
  ACCOUNT: "account",
  SECURITY: "security",
  ADMIN: "admin",
  ANNOUNCEMENTS: "announcements",
} as const;
export type AlertGroup = (typeof AlertGroup)[keyof typeof AlertGroup];

export interface AlertDefinition {
  group: AlertGroup;
  bell?: "always";
  push?: AlertRule;
  email?: AlertRule;
  /** The `MailService` template that carries it, when there is one. */
  mailTemplate?: string;
  /** Who gets it, when not every account can. */
  audience?: "admins" | "social";
}

/**
 * Every alert Loomkeep sends, and on which channel: the bell (an in-app
 * `Notification` row), web push, and email. Delivery code reads it, the
 * notification settings are drawn from it, and the docs' Notifications page
 * is generated from it, so a new alert starts here. Every `NotificationType`
 * and every mail template must appear (enforced by alerts.spec.ts and the
 * API's mail spec).
 */
export const ALERTS = {
  // Activity: someone did something that concerns you.
  COMMENT_REPLY: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  COMMENT_MENTION: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  FOLLOW_REQUEST: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  FOLLOW: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  FOLLOW_ACCEPTED: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  LIST_MEMBER_ADDED: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  LIST_ITEM_ADDED: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  INVITATION_ACCEPTED: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
  },
  IMPORT_FINISHED: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
  },
  // Never in the bell: the Messages launcher carries its own unread count.
  // Pushed only while the recipient has the app open nowhere.
  CHAT_MESSAGE: {
    group: AlertGroup.ACTIVITY,
    push: "on",
    audience: "social",
  },
  // Sent once, when a comment or a review reaches its threshold — not on
  // every reaction or vote.
  COMMENT_REACTIONS: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  REVIEW_VOTES: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "off",
    audience: "social",
  },
  // Every reaction, folded into one unread entry per activity: only the
  // first of a group pushes.
  ACTIVITY_REACTION: {
    group: AlertGroup.ACTIVITY,
    bell: "always",
    push: "on",
    audience: "social",
  },

  // Releases: kept out of the bell, which the calendar and "Up next" cover.
  NEW_EPISODE: {
    group: AlertGroup.RELEASES,
    push: "cadence",
    email: "cadence",
    mailTemplate: "episodeDigest",
  },
  NEW_MOVIE: {
    group: AlertGroup.RELEASES,
    push: "cadence",
    email: "cadence",
    mailTemplate: "episodeDigest",
  },
  NEW_GAME: {
    group: AlertGroup.RELEASES,
    push: "cadence",
    email: "cadence",
    mailTemplate: "episodeDigest",
  },
  NEW_ALBUM: {
    group: AlertGroup.RELEASES,
    push: "cadence",
    email: "cadence",
    mailTemplate: "episodeDigest",
  },
  // Only for the podcasts whose bell was turned on, one line per show.
  NEW_PODCAST_EPISODE: {
    group: AlertGroup.RELEASES,
    push: "cadence",
    email: "cadence",
    mailTemplate: "episodeDigest",
  },
  // In the bell too: nothing else surfaces an announcement, which neither
  // the calendar nor "Up next" can show before there's a date.
  SAGA_SEQUEL_ANNOUNCED: {
    group: AlertGroup.RELEASES,
    bell: "always",
    push: "on",
    email: "off",
    mailTemplate: "sagaSequel",
  },
  // Once a month (first Monday, 9h local): series, books and games left alone
  // for 30 to 180 days. Off on both channels until the account turns it on.
  PAUSED_REMINDER: {
    group: AlertGroup.RELEASES,
    push: "off",
    email: "off",
    mailTemplate: "pausedReminder",
  },

  // Your account: things to know about, settings or not.
  MODERATION_ACTION: {
    group: AlertGroup.ACCOUNT,
    bell: "always",
    email: "always",
    mailTemplate: "moderationDecision",
  },
  REPORT_RESOLVED: {
    group: AlertGroup.ACCOUNT,
    bell: "always",
    audience: "social",
  },
  API_KEYS_REVIEW: { group: AlertGroup.ACCOUNT, bell: "always" },
  API_KEY_EXPIRING: {
    group: AlertGroup.ACCOUNT,
    bell: "always",
    email: "always",
    mailTemplate: "apiKeyExpiring",
  },
  API_KEY_LEAKED: {
    group: AlertGroup.ACCOUNT,
    bell: "always",
    email: "always",
    mailTemplate: "apiKeyLeaked",
  },
  WELCOME: {
    group: AlertGroup.ACCOUNT,
    email: "always",
    mailTemplate: "welcome",
  },
  VERIFY_EMAIL: {
    group: AlertGroup.ACCOUNT,
    email: "always",
    mailTemplate: "verifyEmail",
  },
  INVITATION: {
    group: AlertGroup.ACCOUNT,
    email: "always",
    mailTemplate: "invitation",
  },
  INACTIVITY_WARNING: {
    group: AlertGroup.ACCOUNT,
    email: "always",
    mailTemplate: "inactivityWarning",
  },
  ACCOUNT_DELETION_SCHEDULED: {
    group: AlertGroup.ACCOUNT,
    email: "always",
    mailTemplate: "accountDeletionScheduled",
  },
  // 48 hours before the scheduled date.
  ACCOUNT_DELETION_REMINDER: {
    group: AlertGroup.ACCOUNT,
    email: "always",
    mailTemplate: "accountDeletionReminder",
  },
  // Only when an administrator cancelled it: the person did it themselves otherwise.
  ACCOUNT_DELETION_CANCELLED: {
    group: AlertGroup.ACCOUNT,
    email: "always",
    mailTemplate: "accountDeletionCancelled",
  },
  ACCOUNT_DELETED: {
    group: AlertGroup.ACCOUNT,
    email: "always",
    mailTemplate: "accountDeleted",
  },
  NEWSLETTER: {
    group: AlertGroup.ANNOUNCEMENTS,
    email: "opt-in",
    mailTemplate: "newsletter",
  },
  // Sent from Admin › Communications to every device with push on.
  ADMIN_BROADCAST: { group: AlertGroup.ANNOUNCEMENTS, push: "always" },

  // Security: always by email, which an intruder can't dismiss the way a
  // bell entry is dismissed by reading it.
  PASSWORD_RESET: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "passwordResetLink",
  },
  PASSWORD_CHANGED: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "passwordChanged",
  },
  EMAIL_CHANGE_CODE: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "emailChangeCode",
  },
  EMAIL_CHANGED: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "emailChangedOld",
  },
  EMAIL_CHANGED_NEW_ADDRESS: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "emailChangedNew",
  },
  MFA_EMAIL_CODE: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "mfaEmailCode",
  },
  NEW_DEVICE_LOGIN: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "newDeviceLogin",
  },
  SECURITY_SETTINGS_CHANGED: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "securityAlert",
  },
  RECOVERY_CODE_USED: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "securityAlert",
  },
  SECOND_FACTOR_LOCKED: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "securityAlert",
  },
  API_KEY_CREATED: {
    group: AlertGroup.SECURITY,
    email: "always",
    mailTemplate: "apiKeyCreated",
  },

  // Administrators only.
  ADMIN_REPORTS_PENDING: {
    group: AlertGroup.ADMIN,
    email: "on",
    push: "off",
    mailTemplate: "reportsDigest",
    audience: "admins",
  },
  ADMIN_JOB_FAILED: {
    group: AlertGroup.ADMIN,
    email: "on",
    push: "off",
    mailTemplate: "jobAlert",
    audience: "admins",
  },
  // Every import that fails while being applied — not its analysis, which
  // only rejects a malformed export.
  ADMIN_IMPORT_FAILED: {
    group: AlertGroup.ADMIN,
    email: "on",
    push: "off",
    mailTemplate: "importAlert",
    audience: "admins",
  },
  ADMIN_QUOTA: {
    group: AlertGroup.ADMIN,
    email: "on",
    push: "off",
    mailTemplate: "quotaAlert",
    audience: "admins",
  },
  // The mail server failing to take an email after its retries. Push only,
  // and on by default: an email about it would meet the same server.
  ADMIN_MAIL_FAILED: {
    group: AlertGroup.ADMIN,
    push: "on",
    audience: "admins",
  },
  ADMIN_NEW_USER: {
    group: AlertGroup.ADMIN,
    email: "on",
    push: "off",
    mailTemplate: "adminNewUser",
    audience: "admins",
  },
  // Once per newly published version, while `updateCheckEnabled` is on.
  ADMIN_UPDATE_AVAILABLE: {
    group: AlertGroup.ADMIN,
    email: "off",
    push: "off",
    mailTemplate: "updateAvailable",
    audience: "admins",
  },
  // To the instance's support mailbox rather than to an account, so no one
  // has a setting for it.
  ACCESSIBILITY_REPORT: {
    group: AlertGroup.ADMIN,
    email: "always",
    mailTemplate: "accessibilityReport",
    audience: "admins",
  },
} as const satisfies Record<string, AlertDefinition>;

export type AlertKey = keyof typeof ALERTS;

/**
 * The alerts Admin › Communications can send a sample push of: every one
 * with a push channel, the releases once (one digest carries episodes,
 * films, games, albums and podcasts), and the broadcast left to its own form.
 */
export const PUSH_SAMPLE_KEYS = (Object.keys(ALERTS) as AlertKey[]).filter(
  (key) =>
    "push" in ALERTS[key] &&
    !(
      [
        "NEW_MOVIE",
        "NEW_GAME",
        "NEW_ALBUM",
        "NEW_PODCAST_EPISODE",
        "ADMIN_BROADCAST",
      ] as AlertKey[]
    ).includes(key),
);

/** One account's choices, only where it moved away from the default. */
export type AlertPrefs = Partial<
  Record<AlertKey, Partial<Record<AlertChannel, boolean>>>
>;

/** Whether `channel` can be switched on and off for `key`. */
export function isAlertToggleable(
  key: AlertKey,
  channel: AlertChannel,
): boolean {
  const rule: AlertRule | undefined = (ALERTS[key] as AlertDefinition)[channel];
  return rule === "on" || rule === "off";
}

/** Whether a togglable alert goes out on `channel` for these prefs. */
export function isAlertEnabled(
  prefs: AlertPrefs | null | undefined,
  key: AlertKey,
  channel: AlertChannel,
): boolean {
  const rule: AlertRule | undefined = (ALERTS[key] as AlertDefinition)[channel];
  if (rule === "always") return true;
  if (rule !== "on" && rule !== "off") return false;
  return prefs?.[key]?.[channel] ?? rule === "on";
}
