import type { AlertPrefs, Locale } from "@loomkeep/shared/catalog";
import { Locale as LocaleValues } from "@loomkeep/shared/catalog";
import type {
  ListenService,
  UpdateUserRequestDto,
} from "@loomkeep/shared/contracts";
import { LISTEN_SERVICES, USER_LIMITS } from "@loomkeep/shared/contracts";
import type {
  DigestCadence,
  Domain,
  ListVisibility,
  ReviewVisibility,
  SpoilerSensitivity,
} from "@loomkeep/shared/enums";
import {
  DigestCadence as DigestCadenceValues,
  Domain as DomainValues,
  ListVisibility as ListVisibilityValues,
  ReviewVisibility as ReviewVisibilityValues,
  SpoilerSensitivity as SpoilerSensitivityValues,
} from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class UpdateUserDto implements UpdateUserRequestDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(USER_LIMITS.displayName)
  displayName?: string;

  @IsOptional()
  @IsDateString()
  birthDate?: string | null;

  @IsOptional()
  @IsBoolean()
  allowAdultContent?: boolean;

  @IsOptional()
  @IsIn(Object.values(DigestCadenceValues))
  notifyEmail?: DigestCadence;

  @IsOptional()
  @IsIn(Object.values(DigestCadenceValues))
  notifyPush?: DigestCadence;

  @IsOptional()
  @IsBoolean()
  notifyNewsletter?: boolean;

  // Checked against ALERTS by UsersService (mergeAlertPrefs), not here.
  // An open JSON object: Swagger would otherwise describe it as an empty one.
  @ApiProperty({ type: "object", additionalProperties: true })
  @IsOptional()
  @IsObject()
  alertPrefs?: AlertPrefs;

  // Not validated against the IANA database (no bundled tz-data source of
  // truth) — an invalid value just means the digest cron's Intl.DateTimeFormat
  // call fails softly for that user (see NotificationDigestService), same
  // failure mode as any other malformed free-text field.
  @IsOptional()
  @IsString()
  @MaxLength(100)
  timezone?: string;

  // At least one domain must stay visible; each must be a known Domain.
  @IsOptional()
  @ArrayNotEmpty()
  @IsIn(Object.values(DomainValues), { each: true })
  enabledDomains?: Domain[];

  @IsOptional()
  @IsString()
  @MaxLength(USER_LIMITS.bio)
  bio?: string | null;

  @IsOptional()
  @IsIn(Object.values(ReviewVisibilityValues))
  defaultReviewVisibility?: ReviewVisibility;

  @IsOptional()
  @IsIn(Object.values(ListVisibilityValues))
  defaultListVisibility?: ListVisibility;

  @IsOptional()
  @IsIn([...LocaleValues])
  locale?: Locale;

  @IsOptional()
  @IsBoolean()
  hideProgression?: boolean;

  @IsOptional()
  @IsBoolean()
  chatShowPresence?: boolean;

  @IsOptional()
  @IsBoolean()
  chatShowReadReceipts?: boolean;

  @IsOptional()
  @IsBoolean()
  chatShareWatchProviders?: boolean;

  @IsOptional()
  @IsBoolean()
  feedbackWidget?: boolean;

  @IsOptional()
  @IsIn(Object.values(SpoilerSensitivityValues))
  spoilerSensitivity?: SpoilerSensitivity;

  // Empty is valid (resets to canonical order) — unlike enabledDomains,
  // nothing here needs to stay visible.
  @IsOptional()
  @ArrayMaxSize(Object.values(DomainValues).length)
  @ArrayUnique()
  @IsIn(Object.values(DomainValues), { each: true })
  domainOrder?: Domain[];

  // An ISO 3166-1 code; null (let through by IsOptional) is "automatic".
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  watchRegion?: string | null;

  // Not checked against TMDB's list: an unknown id just never matches an offer.
  @IsOptional()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  watchProviderIds?: number[];

  @IsOptional()
  @ArrayUnique()
  @IsIn(LISTEN_SERVICES, { each: true })
  listenServices?: ListenService[];
}
