import type {
  InstanceSettingKey,
  InstanceSettingsValues,
} from "@loomkeep/shared/contracts";

export class InstanceSettingsValuesResponseDto implements InstanceSettingsValues {
  socialEnabled!: boolean;
  chatEnabled!: boolean;
  gamificationEnabled!: boolean;
  registrationEnabled!: boolean;
  publicApiEnabled!: boolean;
  apiRateLimitFree!: number;
  apiRateLimitPremium!: number;
  updateCheckEnabled!: boolean;
  telemetryEnabled!: boolean;
  mediaDomainEnabled!: boolean;
  gamesDomainEnabled!: boolean;
  booksDomainEnabled!: boolean;
  musicDomainEnabled!: boolean;
  podcastsDomainEnabled!: boolean;
  termsUrl!: string;
  privacyUrl!: string;
  instanceName!: string;
  welcomeMessage!: string;
  supportEmail!: string;
  inactiveAccountDeletionEnabled!: boolean;
  redirectVisitorsEnabled!: boolean;
}

export class InstanceSettingsLocksResponseDto implements Partial<
  Record<InstanceSettingKey, string>
> {
  socialEnabled?: string;
  chatEnabled?: string;
  gamificationEnabled?: string;
  registrationEnabled?: string;
  publicApiEnabled?: string;
  apiRateLimitFree?: string;
  apiRateLimitPremium?: string;
  updateCheckEnabled?: string;
  telemetryEnabled?: string;
  mediaDomainEnabled?: string;
  gamesDomainEnabled?: string;
  booksDomainEnabled?: string;
  musicDomainEnabled?: string;
  podcastsDomainEnabled?: string;
  termsUrl?: string;
  privacyUrl?: string;
  instanceName?: string;
  welcomeMessage?: string;
  supportEmail?: string;
  inactiveAccountDeletionEnabled?: string;
  redirectVisitorsEnabled?: string;
}

export class InstanceSettingsMissingEnvResponseDto implements Partial<
  Record<InstanceSettingKey, string[]>
> {
  mediaDomainEnabled?: string[];
  gamesDomainEnabled?: string[];
  booksDomainEnabled?: string[];
  musicDomainEnabled?: string[];
  podcastsDomainEnabled?: string[];
}

export class InstanceDomainAccountsResponseDto {
  MEDIA!: number;
  GAMES!: number;
  BOOKS!: number;
  MUSIC!: number;
  PODCASTS!: number;
}

export class InstanceSettingsResponseDto {
  values!: InstanceSettingsValuesResponseDto;

  /** Settings pinned by an env var, with that var's name. */
  lockedBy!: InstanceSettingsLocksResponseDto;

  /**
   * Settings that can't take effect for want of env vars, with those vars'
   * names: a domain without its catalogue key stays off whatever its toggle
   * says.
   */
  missingEnv!: InstanceSettingsMissingEnvResponseDto;
}
