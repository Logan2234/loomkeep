import {
  API_RATE_LIMIT_BOUNDS,
  INSTANCE_TEXT_MAX_LENGTH,
} from "@loomkeep/shared/contracts";
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";

/** Empty clears the setting. It becomes a link members click: http(s) only. */
const HTTP_URL_OR_EMPTY = /^$|^https?:\/\/\S+$/i;
const ADDRESS_OR_EMPTY = /^$|^[^\s@]+@[^\s@]+$/;

export class UpdateInstanceSettingsRequestDto {
  @IsOptional()
  @IsBoolean()
  socialEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  chatEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  gamificationEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  registrationEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  publicApiEnabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(API_RATE_LIMIT_BOUNDS.min)
  @Max(API_RATE_LIMIT_BOUNDS.max)
  apiRateLimitFree?: number;

  @IsOptional()
  @IsInt()
  @Min(API_RATE_LIMIT_BOUNDS.min)
  @Max(API_RATE_LIMIT_BOUNDS.max)
  apiRateLimitPremium?: number;

  @IsOptional()
  @IsBoolean()
  updateCheckEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  telemetryEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  mediaDomainEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  gamesDomainEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  booksDomainEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  musicDomainEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  podcastsDomainEnabled?: boolean;

  @IsOptional()
  @Matches(HTTP_URL_OR_EMPTY)
  @MaxLength(INSTANCE_TEXT_MAX_LENGTH.termsUrl)
  termsUrl?: string;

  @IsOptional()
  @Matches(HTTP_URL_OR_EMPTY)
  @MaxLength(INSTANCE_TEXT_MAX_LENGTH.privacyUrl)
  privacyUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(INSTANCE_TEXT_MAX_LENGTH.instanceName)
  instanceName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(INSTANCE_TEXT_MAX_LENGTH.welcomeMessage)
  welcomeMessage?: string;

  @IsOptional()
  @Matches(ADDRESS_OR_EMPTY)
  @MaxLength(INSTANCE_TEXT_MAX_LENGTH.supportEmail)
  supportEmail?: string;

  @IsOptional()
  @IsBoolean()
  inactiveAccountDeletionEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  redirectVisitorsEnabled?: boolean;
}
