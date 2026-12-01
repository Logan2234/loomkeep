import type { AlertPrefs, Locale } from "@loomkeep/shared/catalog";
import { Locale as LocaleValues } from "@loomkeep/shared/catalog";
import type { ListenService } from "@loomkeep/shared/contracts";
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

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(USER_LIMITS.displayName)
  displayName?: string;

  /** ISO date (YYYY-MM-DD); pass null to clear it. */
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

  /** Profile bio (social); pass null or "" to clear it. */
  @IsOptional()
  @IsString()
  @MaxLength(USER_LIMITS.bio)
  bio?: string | null;

  /** Default audience for new reviews (social). */
  @IsOptional()
  @IsIn(Object.values(ReviewVisibilityValues))
  defaultReviewVisibility?: ReviewVisibility;

  /** Default audience for new lists (social). */
  @IsOptional()
  @IsIn(Object.values(ListVisibilityValues))
  defaultListVisibility?: ListVisibility;

  /** UI language (Paraglide locale code). */
  @IsOptional()
  @IsIn([...LocaleValues])
  locale?: Locale;

  /** See `UserDto.hideProgression`. */
  @IsOptional()
  @IsBoolean()
  hideProgression?: boolean;

  /** See `UserDto.chatShowPresence`. */
  @IsOptional()
  @IsBoolean()
  chatShowPresence?: boolean;

  /** See `UserDto.chatShowReadReceipts`. */
  @IsOptional()
  @IsBoolean()
  chatShowReadReceipts?: boolean;

  /** See `UserDto.chatShareWatchProviders`. */
  @IsOptional()
  @IsBoolean()
  chatShareWatchProviders?: boolean;

  /** See `UserDto.feedbackWidget`. */
  @IsOptional()
  @IsBoolean()
  feedbackWidget?: boolean;

  /** See `UserDto.spoilerSensitivity`. */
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

  /** See `UserDto.listenServices`. */
  @IsOptional()
  @ArrayUnique()
  @IsIn(LISTEN_SERVICES, { each: true })
  listenServices?: ListenService[];
}
