import type { Locale } from "@loomkeep/shared/catalog";
import type { MailLayout } from "./mail-layout";
import type { TemplateBody } from "./mail.types";
import {
  buildAccountDeleted,
  buildAccountDeletionCancelled,
  buildAccountDeletionReminder,
  buildAccountDeletionScheduled,
  buildEmailChangeCode,
  buildEmailChangedNew,
  buildEmailChangedOld,
  buildInactivityWarning,
  buildInvitation,
  buildMfaEmailCode,
  buildNewDeviceLogin,
  buildPasswordChanged,
  buildPasswordResetLink,
  buildSecurityAlert,
  buildVerifyEmail,
  buildWelcome,
} from "./templates/account";
import {
  buildAccessibilityReport,
  buildAdminNewUser,
  buildImportAlert,
  buildJobAlert,
  buildQuotaAlert,
  buildReportsDigest,
  buildUpdateAvailable,
} from "./templates/admin";
import {
  buildApiKeyCreated,
  buildApiKeyExpiring,
  buildApiKeyLeaked,
} from "./templates/api-keys";
import {
  buildEpisodeDigest,
  buildPausedReminder,
  buildSagaSequel,
} from "./templates/library";
import { buildModerationDecision } from "./templates/moderation";
import { buildNewsletter } from "./templates/newsletter";

/** Every email Loomkeep sends, by the key `MailService.send` takes. */
export const MAIL_TEMPLATES = {
  accountDeleted: buildAccountDeleted,
  accountDeletionCancelled: buildAccountDeletionCancelled,
  accountDeletionReminder: buildAccountDeletionReminder,
  accountDeletionScheduled: buildAccountDeletionScheduled,
  emailChangeCode: buildEmailChangeCode,
  emailChangedNew: buildEmailChangedNew,
  emailChangedOld: buildEmailChangedOld,
  inactivityWarning: buildInactivityWarning,
  invitation: buildInvitation,
  mfaEmailCode: buildMfaEmailCode,
  newDeviceLogin: buildNewDeviceLogin,
  passwordChanged: buildPasswordChanged,
  passwordResetLink: buildPasswordResetLink,
  securityAlert: buildSecurityAlert,
  verifyEmail: buildVerifyEmail,
  welcome: buildWelcome,
  accessibilityReport: buildAccessibilityReport,
  adminNewUser: buildAdminNewUser,
  importAlert: buildImportAlert,
  jobAlert: buildJobAlert,
  quotaAlert: buildQuotaAlert,
  reportsDigest: buildReportsDigest,
  updateAvailable: buildUpdateAvailable,
  apiKeyCreated: buildApiKeyCreated,
  apiKeyExpiring: buildApiKeyExpiring,
  apiKeyLeaked: buildApiKeyLeaked,
  episodeDigest: buildEpisodeDigest,
  pausedReminder: buildPausedReminder,
  sagaSequel: buildSagaSequel,
  moderationDecision: buildModerationDecision,
  newsletter: buildNewsletter,
};

export type MailTemplateKey = keyof typeof MAIL_TEMPLATES;

/** What the template needs beyond the layout and the recipient's language. */
export type MailTemplateParams<K extends MailTemplateKey> =
  (typeof MAIL_TEMPLATES)[K] extends (
    layout: MailLayout,
    locale: Locale,
    ...params: infer P
  ) => TemplateBody
    ? P
    : never;

export function renderMail<K extends MailTemplateKey>(
  key: K,
  layout: MailLayout,
  locale: Locale,
  params: MailTemplateParams<K>,
): TemplateBody {
  // TypeScript can't tie a looked-up function to the tuple of the same key.
  const build = MAIL_TEMPLATES[key] as unknown as (
    layout: MailLayout,
    locale: Locale,
    ...params: MailTemplateParams<K>
  ) => TemplateBody;
  return build(layout, locale, ...params);
}
