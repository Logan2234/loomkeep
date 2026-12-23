import { m } from "#lib/paraglide/messages.js";
import type { AlertKey } from "@loomkeep/shared/catalog";

const LABELS: Partial<Record<AlertKey, () => string>> = {
  CHAT_MESSAGE: m.settings_alert_chat_message,
  COMMENT_REPLY: m.settings_alert_comment_reply,
  COMMENT_MENTION: m.settings_alert_comment_mention,
  COMMENT_REACTIONS: m.settings_alert_comment_reactions,
  REVIEW_VOTES: m.settings_alert_review_votes,
  ACTIVITY_REACTION: m.settings_alert_activity_reactions,
  FOLLOW_REQUEST: m.settings_alert_follow_request,
  FOLLOW: m.settings_alert_follow,
  FOLLOW_ACCEPTED: m.settings_alert_follow_accepted,
  LIST_MEMBER_ADDED: m.settings_alert_list_member_added,
  LIST_ITEM_ADDED: m.settings_alert_list_item_added,
  INVITATION_ACCEPTED: m.settings_alert_invitation_accepted,
  IMPORT_FINISHED: m.settings_alert_import_finished,
  NEW_EPISODE: m.settings_communications_releases_title,
  SAGA_SEQUEL_ANNOUNCED: m.settings_alert_saga_sequel,
  PAUSED_REMINDER: m.settings_alert_paused_reminder,
  ADMIN_REPORTS_PENDING: m.settings_alert_admin_reports_pending,
  ADMIN_JOB_FAILED: m.settings_alert_admin_job_failed,
  ADMIN_IMPORT_FAILED: m.settings_alert_admin_import_failed,
  ADMIN_QUOTA: m.settings_alert_admin_quota,
  ADMIN_MAIL_FAILED: m.settings_alert_admin_mail_failed,
  ADMIN_NEW_USER: m.settings_alert_admin_new_user,
  ADMIN_UPDATE_AVAILABLE: m.settings_alert_admin_update_available,
};

/** An alert's name, in the settings as in the admin; its key when it has none. */
export const alertLabel = (key: AlertKey): string => LABELS[key]?.() ?? key;
