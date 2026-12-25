import type { AlertPrefs, Locale } from "@loomkeep/shared/catalog";
import type { ListenService } from "@loomkeep/shared/contracts";
import { LISTEN_SERVICES } from "@loomkeep/shared/contracts";
import type {
  AcquisitionSource,
  DigestCadence,
  Domain,
  ListVisibility,
  ProfileAccess,
  ReviewVisibility,
  Role,
  SpoilerSensitivity,
} from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";
import { HomeLayoutBody, HomePhoneLayoutBody } from "./home-layout.dto";

export class UserResponseDto {
  /**
   * The account's id.
   * @example "cm1q2w3e4r5t6y7u8i9o0p1a"
   */
  id!: string;

  /**
   * Sign-in email address.
   * @example "alice.martin@example.com"
   */
  email!: string;

  /**
   * Unique handle, used in profile URLs.
   * @example "alice"
   */
  username!: string;

  /**
   * Name shown in the app.
   * @example "Alice Martin"
   */
  displayName!: string;

  /**
   * Date of birth, when given (gates adult content).
   * @example "1994-05-12"
   */
  birthDate!: string | null;

  /**
   * Whether adult titles are shown.
   * @example false
   */
  allowAdultContent!: boolean;

  /**
   * How often new-episode emails are sent.
   * @example "WEEKLY"
   */
  notifyEmail!: DigestCadence;

  /**
   * How often new-episode push notifications are sent.
   * @example "WEEKLY"
   */
  notifyPush!: DigestCadence;

  /**
   * Subscribed to the release newsletter.
   * @example true
   */
  notifyNewsletter!: boolean;

  /**
   * Per-alert channel choices that differ from the defaults.
   * @example { "COMMENT_REPLY": { "push": true } }
   */
  @ApiProperty({ type: "object", additionalProperties: true })
  alertPrefs!: AlertPrefs;

  /**
   * IANA time zone, for dates and digests.
   * @example "Europe/Paris"
   */
  timezone!: string;

  /**
   * Whether the email address was confirmed.
   * @example true
   */
  emailVerified!: boolean;

  /**
   * USER, or ADMIN for the instance's administrators.
   * @example "USER"
   */
  role!: Role;

  /**
   * Domains turned on for the account.
   * @example ["MEDIA", "GAMES", "BOOKS"]
   */
  enabledDomains!: Domain[];

  /**
   * The profile's bio, if any.
   * @example "Mostly anime and slow sci-fi."
   */
  bio!: string | null;

  /**
   * Visibility a new review starts with.
   * @example "PUBLIC"
   */
  defaultReviewVisibility!: ReviewVisibility;

  /**
   * Visibility a new list starts with.
   * @example "PRIVATE"
   */
  defaultListVisibility!: ListVisibility;

  /**
   * Who can open the profile: PUBLIC, PRIVATE (friends) or GHOST (nobody).
   * @example "PUBLIC"
   */
  profileAccess!: ProfileAccess;

  /**
   * Off: only friends find the account in the member search.
   * @example true
   */
  discoverable!: boolean;

  /**
   * Interface language.
   * @example "fr"
   */
  locale!: Locale;

  /**
   * When the account was created.
   * @example "2026-03-14T09:26:53.000Z"
   */
  createdAt!: string;

  /**
   * When the first-run setup was completed.
   * @example "2026-03-14T09:26:53.000Z"
   */
  onboardedAt!: string | null;

  /**
   * How the user heard of Loomkeep, if they said.
   * @example "REDDIT"
   */
  acquisitionSource!: AcquisitionSource | null;

  /**
   * Avatar image, if one was uploaded.
   * @example "https://loomkeep.app/api/users/cm1q2w3e4r5t6y7u8i9o0p1a/avatar"
   */
  avatarUrl!: string | null;

  /**
   * Version of the terms of service last accepted.
   * @example "2026-06-01"
   */
  acceptedTermsVersion!: string | null;

  /**
   * Two-factor authentication by authenticator app is on.
   * @example true
   */
  mfaTotpEnabled!: boolean;

  /**
   * Two-factor authentication by emailed code is on.
   * @example false
   */
  mfaEmailEnabled!: boolean;

  /**
   * Level and experience hidden from others.
   * @example false
   */
  hideProgression!: boolean;

  /**
   * Friends see this account online and typing in Messages. Reciprocal.
   * @example true
   */
  chatShowPresence!: boolean;

  /**
   * Friends see when this account read their messages. Reciprocal.
   * @example true
   */
  chatShowReadReceipts!: boolean;

  /**
   * Friends see which of `watchProviderIds` this account has, on a `/where`
   * card in Messages. Off by default.
   * @example false
   */
  chatShareWatchProviders!: boolean;

  /**
   * The feedback launcher is shown, on an instance that has one.
   * @example true
   */
  feedbackWidget!: boolean;

  /**
   * How spoilers are handled: AUTO (hidden until watched), ALWAYS_HIDDEN or
   * ALWAYS_REVEALED.
   * @example "AUTO"
   */
  spoilerSensitivity!: SpoilerSensitivity;

  /**
   * Order of the domains in the menu.
   * @example ["MEDIA", "BOOKS", "GAMES"]
   */
  domainOrder!: Domain[];

  /**
   * Country whose streaming offers are shown (ISO 3166-1); null for
   * automatic.
   * @example "FR"
   */
  watchRegion!: string | null;

  /**
   * TMDB ids of the streaming services the account has.
   * @example [8, 337]
   */
  watchProviderIds!: number[];

  /**
   * The music services the account listens on, put first on an album's page.
   * @example ["SPOTIFY", "BANDCAMP"]
   */
  @ApiProperty({ enum: LISTEN_SERVICES, isArray: true })
  listenServices!: ListenService[];

  /** The home page's widget grid; null for the default one. */
  homeLayout!: HomeLayoutBody | null;

  /** The phone home's widgets in order; null for the phone default. */
  homePhoneLayout!: HomePhoneLayoutBody | null;

  /**
   * When the account is due to be deleted; null when no deletion is scheduled.
   * @example "2026-11-04T05:15:00.000Z"
   */
  deletionScheduledFor!: string | null;

  /**
   * The account sees the redesigned interface.
   * @example false
   */
  uiV2!: boolean;
}
