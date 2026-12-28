import type { AdminImportStatus } from "@loomkeep/shared/contracts";
import type {
  AcquisitionSource,
  DigestCadence,
  Domain,
  ModerationMeasure,
  ProfileAccess,
  PushPlatform,
  ReviewVisibility,
  SecurityEventType,
} from "@loomkeep/shared/enums";
import { AdminUserResponseDto } from "./admin-user-response.dto";

export class AdminUserJourneyResponseDto {
  onboardedAt!: string | null;
  acquisitionSource!: AcquisitionSource | null;
  acquisitionSourceOther!: string | null;
  acceptedTermsVersion!: string | null;
  acceptedTermsAt!: string | null;
  ageBracket!: string | null;
}

export class AdminUserApiKeyResponseDto {
  id!: string;
  name!: string;

  /** The key's last characters, as shown to its owner. */
  suffix!: string;
  lastUsedAt!: string | null;
  expiresAt!: string | null;
}

export class AdminUserDeviceResponseDto {
  id!: string;
  userAgent!: string | null;
  lastSeenAt!: string;
}

export class AdminUserPushSubscriptionResponseDto {
  id!: string;
  platform!: PushPlatform;
  userAgent!: string | null;
  createdAt!: string;
}

export class AdminUserSecurityEventResponseDto {
  id!: string;
  type!: SecurityEventType;
  createdAt!: string;
}

export class AdminUserSecurityResponseDto {
  passkeys!: number;
  passwordless!: boolean;
  recoveryCodesLeft!: number;
  apiKeys!: AdminUserApiKeyResponseDto[];
  devices!: AdminUserDeviceResponseDto[];
  pushSubscriptions!: AdminUserPushSubscriptionResponseDto[];
  events!: AdminUserSecurityEventResponseDto[];
}

export class AdminUserPreferencesResponseDto {
  locale!: string;
  timezone!: string;
  watchRegion!: string | null;
  watchProviderCount!: number;
  notifyEmail!: DigestCadence;
  notifyPush!: DigestCadence;
  newsletter!: boolean;
  newsletterOptInAt!: string | null;
  profileAccess!: ProfileAccess;
  defaultReviewVisibility!: ReviewVisibility;
  allowAdultContent!: boolean;
}

export class AdminUserImportResponseDto {
  id!: string;
  sourceId!: string;

  status!: AdminImportStatus;
  itemCount!: number;
  /** Null while it runs. */
  finishedAt!: string | null;
}

export class AdminUserRecentAdditionResponseDto {
  id!: string;
  title!: string;
  domain!: Domain;

  /** Client route to the work's page, null when the catalog id is unknown. */
  href!: string | null;
  addedAt!: string;
}

export class AdminUserEngagementResponseDto {
  achievements!: number;
  sharedListMemberships!: number;
  savedViews!: number;
}

/** How many of each the account has: the lists themselves load on demand. */
export class AdminUserActivityResponseDto {
  reviews!: number;

  /** Deleted ones left out. */
  comments!: number;

  /** Accepted follows only, both ways. */
  followers!: number;
  following!: number;

  /** Owned or shared with the account as an editor. */
  lists!: number;

  /** Against the account itself or something it wrote. */
  reports!: number;
}

export class AdminUserModerationDecisionResponseDto {
  id!: string;
  measure!: ModerationMeasure;
  tosClause!: string;
  decidedAt!: string;

  /** Null once the deciding admin's account is gone, or for an automated decision. */
  decidedByName!: string | null;
}

export class AdminUserModerationResponseDto {
  decisions!: AdminUserModerationDecisionResponseDto[];
  reportsFiled!: number;
  blocking!: number;
  blockedBy!: number;
}

/** Everything the admin account page shows beyond the table row. */
export class AdminUserDetailResponseDto {
  user!: AdminUserResponseDto;
  journey!: AdminUserJourneyResponseDto;
  security!: AdminUserSecurityResponseDto;
  preferences!: AdminUserPreferencesResponseDto;

  /** The latest imports, newest first. */
  imports!: AdminUserImportResponseDto[];

  /** The latest works saved, every domain together, newest first. */
  recentAdditions!: AdminUserRecentAdditionResponseDto[];
  engagement!: AdminUserEngagementResponseDto;
  activity!: AdminUserActivityResponseDto;
  moderation!: AdminUserModerationResponseDto;
}
