import type {
  InstanceSettingKey,
  InstanceSettingsValues,
} from "@loomkeep/shared/contracts";
import {
  API_RATE_LIMIT_BOUNDS,
  DEFAULT_INSTANCE_SETTINGS,
  INSTANCE_SETTING_ENV,
  INSTANCE_TEXT_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import { Logger } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { isHostedOrigin } from "../common/instance-defaults";
import { primaryWebOrigin } from "../common/web-origin.util";

const logger = new Logger("InstanceSettings");
// Read on every request: say it once per variable, not once per call.
const warnedKeys = new Set<InstanceSettingKey>();

// The settings row as last read, kept here rather than behind an injected
// service so the long-standing sync helpers (isSocialEnabled & co.) keep
// their call sites. InstanceSettingsService is its only writer.
let stored: InstanceSettingsValues = { ...DEFAULT_INSTANCE_SETTINGS };

export function setStoredInstanceSettings(
  values: InstanceSettingsValues,
): void {
  stored = { ...values };
}

// The accounts that have the V2 interface: a temporary rollout list, not a
// setting, so no env var overrides it.
let uiV2Emails = new Set<string>();

export function parseUiV2Emails(list: string): string[] {
  const emails = list
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(emails)];
}

export function setStoredUiV2Emails(list: string): void {
  uiV2Emails = new Set(parseUiV2Emails(list));
}

export function hasUiV2(email: string): boolean {
  return uiV2Emails.has(email.toLowerCase());
}

const TRUE_VALUES = new Set(["true", "1", "yes", "on"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off"]);

/**
 * A value it can't read is null, so the stored setting applies: reading
 * `REGISTRATION_ENABLED=0` as "open" because it isn't the word "false", or
 * a rate limit typo as NaN (which refused every public API call), turned a
 * mistake into the opposite of what the operator meant.
 */
function parseBoolean(raw: string): boolean | null {
  const value = raw.trim().toLowerCase();
  if (TRUE_VALUES.has(value)) return true;
  if (FALSE_VALUES.has(value)) return false;
  return null;
}

function parseRateLimit(raw: string): number | null {
  const value = Number(raw.trim());
  return Number.isInteger(value) &&
    value >= API_RATE_LIMIT_BOUNDS.min &&
    value <= API_RATE_LIMIT_BOUNDS.max
    ? value
    : null;
}

function parseText(key: keyof typeof INSTANCE_TEXT_MAX_LENGTH) {
  return (raw: string): string | null => {
    const value = raw.trim();
    return value.length <= INSTANCE_TEXT_MAX_LENGTH[key] ? value : null;
  };
}

function parseHttpUrl(key: "termsUrl" | "privacyUrl") {
  return (raw: string): string | null => {
    const value = parseText(key)(raw);
    return value && /^https?:\/\/\S+$/i.test(value) ? value : null;
  };
}

const PARSE: {
  [K in InstanceSettingKey]: (raw: string) => InstanceSettingsValues[K] | null;
} = {
  socialEnabled: parseBoolean,
  chatEnabled: parseBoolean,
  gamificationEnabled: parseBoolean,
  registrationEnabled: parseBoolean,
  publicApiEnabled: parseBoolean,
  apiRateLimitFree: parseRateLimit,
  apiRateLimitPremium: parseRateLimit,
  updateCheckEnabled: parseBoolean,
  telemetryEnabled: parseBoolean,
  mediaDomainEnabled: parseBoolean,
  gamesDomainEnabled: parseBoolean,
  booksDomainEnabled: parseBoolean,
  musicDomainEnabled: parseBoolean,
  podcastsDomainEnabled: parseBoolean,
  termsUrl: parseHttpUrl("termsUrl"),
  privacyUrl: parseHttpUrl("privacyUrl"),
  instanceName: parseText("instanceName"),
  welcomeMessage: parseText("welcomeMessage"),
  supportEmail: parseText("supportEmail"),
  inactiveAccountDeletionEnabled: parseBoolean,
  redirectVisitorsEnabled: parseBoolean,
};

/** The env var's value when it's set and readable, else null. */
export function envOverride<K extends InstanceSettingKey>(
  config: ConfigService,
  key: K,
): InstanceSettingsValues[K] | null {
  const raw = config.get<string>(INSTANCE_SETTING_ENV[key]);
  if (raw === undefined || raw === "") return null;

  const value = PARSE[key](raw);

  if (value === null && !warnedKeys.has(key)) {
    warnedKeys.add(key);
    logger.warn(
      `Ignoring ${INSTANCE_SETTING_ENV[key]}="${raw}": not a value it can read`,
    );
  }

  return value;
}

/** A setting's effective value: its env var when set, else the stored row. */
export function instanceSetting<K extends InstanceSettingKey>(
  config: ConfigService,
  key: K,
): InstanceSettingsValues[K] {
  return envOverride(config, key) ?? stored[key];
}

/** True on loomkeep.app, which keeps its own legal pages, name and rules. */
export function isHostedConfig(config: ConfigService): boolean {
  return isHostedOrigin(primaryWebOrigin(config.get<string>("WEB_ORIGIN")));
}

/**
 * "How did you hear of Loomkeep?" is loomkeep.app's own question.
 * `PUBLIC_FORCE_HOSTED` asks it in development too, as the web shows itself
 * hosted there.
 */
export function asksAcquisitionSource(config: ConfigService): boolean {
  return (
    isHostedConfig(config) ||
    config.get<string>("PUBLIC_FORCE_HOSTED") === "true"
  );
}

/** A setting loomkeep.app ignores: its default there. */
export function selfHostSetting<K extends InstanceSettingKey>(
  config: ConfigService,
  key: K,
): InstanceSettingsValues[K] {
  return isHostedConfig(config)
    ? DEFAULT_INSTANCE_SETTINGS[key]
    : instanceSetting(config, key);
}
