import { Domain } from "../enums";

/**
 * Instance-wide configuration an admin changes from Admin › Settings. Each
 * setting also has an env var: when set, it wins and the setting is locked
 * in the admin page — configuration as code stays authoritative.
 */
export interface InstanceSettingsValues {
  socialEnabled: boolean;
  /** Private messages between friends; only effective with `socialEnabled`. */
  chatEnabled: boolean;
  gamificationEnabled: boolean;
  registrationEnabled: boolean;
  publicApiEnabled: boolean;
  /** Requests per minute on the public API, per account. */
  apiRateLimitFree: number;
  apiRateLimitPremium: number;
  /** Daily check for a newer Loomkeep version, shown in Admin › Services. */
  updateCheckEnabled: boolean;
  /**
   * Sends the instance's random id and version along with the update check,
   * so self-hosted instances can be counted. Only effective with
   * `updateCheckEnabled`.
   */
  telemetryEnabled: boolean;
  /**
   * Whether the instance offers each domain. One that is off, or whose
   * catalogue key is missing, disappears from the app for everyone; the
   * library entries stay, and come back when it is turned on again.
   */
  mediaDomainEnabled: boolean;
  gamesDomainEnabled: boolean;
  booksDomainEnabled: boolean;
  musicDomainEnabled: boolean;
  podcastsDomainEnabled: boolean;
  /**
   * The settings below are read on self-hosted instances only, except
   * `supportEmail`. An empty string means unset.
   *
   * The operator's own terms: with neither URL, nothing is to be accepted.
   */
  termsUrl: string;
  privacyUrl: string;
  /** Replaces "Loomkeep" on the public pages and in the e-mail header. */
  instanceName: string;
  welcomeMessage: string;
  /** Where members reach the operator, and e-mails reply. */
  supportEmail: string;
  /** Warn after 24 months without a sign-in, delete after 36. */
  inactiveAccountDeletionEnabled: boolean;
  /** Visitors who aren't signed in skip the landing page. */
  redirectVisitorsEnabled: boolean;
}
export type InstanceSettingKey = keyof InstanceSettingsValues;

export const INSTANCE_SETTING_ENV: Record<InstanceSettingKey, string> = {
  socialEnabled: "SOCIAL_ENABLED",
  chatEnabled: "CHAT_ENABLED",
  gamificationEnabled: "GAMIFICATION_ENABLED",
  registrationEnabled: "REGISTRATION_ENABLED",
  publicApiEnabled: "PUBLIC_API_ENABLED",
  apiRateLimitFree: "API_RATE_LIMIT_FREE",
  apiRateLimitPremium: "API_RATE_LIMIT_PREMIUM",
  updateCheckEnabled: "UPDATE_CHECK_ENABLED",
  telemetryEnabled: "TELEMETRY_ENABLED",
  mediaDomainEnabled: "MEDIA_DOMAIN_ENABLED",
  gamesDomainEnabled: "GAMES_DOMAIN_ENABLED",
  booksDomainEnabled: "BOOKS_DOMAIN_ENABLED",
  musicDomainEnabled: "MUSIC_DOMAIN_ENABLED",
  podcastsDomainEnabled: "PODCASTS_DOMAIN_ENABLED",
  termsUrl: "TERMS_URL",
  privacyUrl: "PRIVACY_URL",
  instanceName: "INSTANCE_NAME",
  welcomeMessage: "INSTANCE_WELCOME_MESSAGE",
  supportEmail: "MAIL_SUPPORT_ADDRESS",
  inactiveAccountDeletionEnabled: "INACTIVE_ACCOUNT_DELETION_ENABLED",
  redirectVisitorsEnabled: "REDIRECT_VISITORS_ENABLED",
};

/**
 * The switch of each domain the instance can turn off. The "coming soon"
 * BOARDGAMES has none: there is nothing behind it to turn off.
 */
export const DOMAIN_SETTING = {
  [Domain.MEDIA]: "mediaDomainEnabled",
  [Domain.GAMES]: "gamesDomainEnabled",
  [Domain.BOOKS]: "booksDomainEnabled",
  [Domain.MUSIC]: "musicDomainEnabled",
  [Domain.PODCASTS]: "podcastsDomainEnabled",
} as const satisfies Partial<Record<Domain, InstanceSettingKey>>;

export type InstanceDomain = keyof typeof DOMAIN_SETTING;
export type DomainSettingKey = (typeof DOMAIN_SETTING)[InstanceDomain];

/**
 * What a fresh instance starts with. Registration starts closed: the first
 * account still gets in (see `isRegistrationOpenFor`), and an instance that
 * already has its row keeps what it stored.
 */
export const DEFAULT_INSTANCE_SETTINGS: InstanceSettingsValues = {
  socialEnabled: false,
  chatEnabled: false,
  gamificationEnabled: false,
  registrationEnabled: false,
  publicApiEnabled: true,
  apiRateLimitFree: 60,
  apiRateLimitPremium: 300,
  updateCheckEnabled: true,
  telemetryEnabled: true,
  mediaDomainEnabled: true,
  gamesDomainEnabled: true,
  booksDomainEnabled: true,
  musicDomainEnabled: true,
  podcastsDomainEnabled: true,
  termsUrl: "",
  privacyUrl: "",
  instanceName: "",
  welcomeMessage: "",
  supportEmail: "",
  inactiveAccountDeletionEnabled: false,
  redirectVisitorsEnabled: false,
};

export const INSTANCE_TEXT_MAX_LENGTH = {
  termsUrl: 500,
  privacyUrl: 500,
  instanceName: 40,
  welcomeMessage: 280,
  supportEmail: 254,
} as const;

export const API_RATE_LIMIT_BOUNDS = { min: 1, max: 10_000 } as const;
