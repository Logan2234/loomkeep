import { ErrorCode, LEGAL_VERSION } from "@loomkeep/shared/catalog";
import {
  HOME_GRID_COLUMNS,
  OTP_CODE_LENGTH,
  RealtimeEvent,
} from "@loomkeep/shared/contracts";
import { AcquisitionSource, Domain, XpReason } from "@loomkeep/shared/enums";
import { isAdult } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, type User } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { CsvExportService } from "../account/csv-export.service";
import { DataExportService } from "../account/data-export.service";
import { ApiKeysService } from "../api-keys/api-keys.service";
import {
  BCRYPT_ROUNDS,
  toUserDto,
  USER_DTO_INCLUDE,
} from "../auth/auth.service";
import { SessionCacheService } from "../auth/session-cache.service";
import { revokeSessionsWith } from "../auth/session-revocation.util";
import { AppException } from "../common/app.exception";
import { randomNumericCode, sha256Hex } from "../common/crypto.util";
import { HibpService } from "../common/hibp.service";
import { parseEnumParam } from "../common/parse-enum-param.util";
import { isUniqueViolation } from "../common/prisma-error.util";
import { EntitlementService } from "../entitlements/entitlement.service";
import { type EntitlementDto } from "../entitlements/entitlement.types";
import { EventsGateway } from "../events/events.gateway";
import { XpService } from "../gamification/xp.service";
import { asksAcquisitionSource } from "../instance-settings/instance-settings.store";
import { MailService } from "../mail/mail.service";
import {
  mergeAlertPrefs,
  readAlertPrefs,
} from "../notifications/alert-prefs.util";
import { PrismaService } from "../prisma/prisma.service";
import { SecurityEventService } from "../security/security-event.service";
import type { SocialProfileResponseDto } from "../social/dto/social-profile-response.dto";
import { ProfileService } from "../social/profile.service";
import {
  matchesMimeType,
  reencodeAvatar,
  STORED_AVATAR_MIME_TYPE,
} from "./avatar.util";
import type { AccountDeletionSummaryResponseDto } from "./dto/account-deletion-summary-response.dto";
import type { ChangeEmailDto } from "./dto/change-email.dto";
import type { ChangePasswordDto } from "./dto/change-password.dto";
import type { ConfirmEmailChangeDto } from "./dto/confirm-email-change.dto";
import type { CsvExportResponseDto } from "./dto/csv-export-response.dto";
import type { UserDataExportResponseDto } from "./dto/data-export/user-data-export-response.dto";
import type {
  HomeLayoutBody,
  HomePhoneLayoutBody,
} from "./dto/home-layout.dto";
import type { SetAcquisitionSourceDto } from "./dto/set-acquisition-source.dto";
import type { UpdateUserDto } from "./dto/update-user.dto";
import type { UpdateUsernameDto } from "./dto/update-username.dto";
import type { UploadAvatarDto } from "./dto/upload-avatar.dto";
import type { UserResponseDto } from "./dto/user-response.dto";
import type { UsernameAvailabilityResponseDto } from "./dto/username-availability-response.dto";
import type { WidgetTokenResponseDto } from "./dto/widget-token-response.dto";
import { toHomeLayoutJson } from "./home-layout.util";
import { preferencesOf, upsertPreferences } from "./preferences.util";
import { signWidgetToken } from "./widget-token.util";

const FULL_EXPORT_INTERVAL_MS = 60 * 60 * 1000;

// Decoded byte ceiling for an uploaded avatar — base64 for this is checked by
// UploadAvatarDto's MaxLength, this is the belt-and-suspenders check on the
// actual decoded buffer.
const MAX_AVATAR_BYTES = 2.5 * 1024 * 1024;

const EMAIL_CHANGE_TTL_MINUTES = 15;
const MAX_EMAIL_CHANGE_ATTEMPTS = 5;

@Injectable()
export class UsersService {
  // userId → when its last full export started; one instance, in memory.
  private readonly lastFullExportAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly security: SecurityEventService,
    private readonly dataExport: DataExportService,
    private readonly csvExport: CsvExportService,
    private readonly config: ConfigService,
    private readonly hibp: HibpService,
    private readonly entitlements: EntitlementService,
    private readonly profiles: ProfileService,
    private readonly xp: XpService,
    private readonly events: EventsGateway,
    private readonly apiKeys: ApiKeysService,
    private readonly sessionCache: SessionCacheService,
  ) {}

  /** What revokeSessionsWith reaches. */
  private get sessionDeps() {
    return {
      prisma: this.prisma,
      sessionCache: this.sessionCache,
      events: this.events,
    };
  }

  async getMe(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
    });

    if (!user) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.UserAccountNotFound,
        undefined,
        "User not found",
      );
    }

    return toUserDto(user);
  }

  /**
   * Your own profile. Deliberately served here rather than through
   * `GET /social/users/:username`: that whole controller sits behind
   * `SocialFeatureGuard`, so on a SOCIAL_ENABLED=false instance the profile
   * page — level, XP, streak, per-domain counts, none of them social — had
   * no endpoint at all and rendered as "not found".
   */
  async getMyProfile(userId: string): Promise<SocialProfileResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { username: true },
    });

    if (!user) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.UserAccountNotFound,
      );
    }

    return this.profiles.getProfile(userId, user.username);
  }

  /**
   * Signs a short-lived (5 min) SSO token for Quackback's feedback widget
   * "Verified identity only" mode — the widget trusts this signature
   * instead of asking the visitor to type in their own email. Re-signed on
   * every call rather than cached, since it always expires quickly anyway.
   */
  async getWidgetToken(
    userId: string,
    email: string,
  ): Promise<WidgetTokenResponseDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true },
    });

    const ssoToken = signWidgetToken(
      {
        sub: userId,
        email,
        name: user.displayName,
        exp: Math.floor(Date.now() / 1000) + 300,
      },
      this.config.getOrThrow<string>("QUACKBACK_WIDGET_SECRET"),
    );

    return { ssoToken };
  }

  async getAvatar(
    id: string,
  ): Promise<{ avatar: Buffer; avatarMimeType: string }> {
    const avatar = await this.prisma.userAvatar.findUnique({
      where: { userId: id },
      select: { data: true, mimeType: true },
    });

    if (!avatar) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.UserAvatarNotFound,
      );
    }

    return {
      avatar: Buffer.from(avatar.data),
      avatarMimeType: avatar.mimeType,
    };
  }

  async uploadAvatar(
    userId: string,
    dto: UploadAvatarDto,
  ): Promise<UserResponseDto> {
    const buffer = Buffer.from(dto.data, "base64");

    if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.UserAvatarTooLarge,
      );
    }

    if (!matchesMimeType(buffer, dto.mimeType)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.UserAvatarInvalidType,
        undefined,
        "File does not match the declared image type",
      );
    }

    // Kept above as a cheap, precise rejection; the re-encode below is what
    // actually guarantees what lands in the database (see reencodeAvatar).
    let encoded: Uint8Array<ArrayBuffer>;

    try {
      encoded = await reencodeAvatar(buffer);
    } catch {
      // Magic bytes matched but the decoder refused it: truncated, corrupt,
      // or a header glued onto something else.
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.UserAvatarInvalidType,
        undefined,
        "Image could not be decoded",
      );
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        avatarUpdatedAt: new Date(),
        avatarImage: {
          upsert: {
            create: { data: encoded, mimeType: STORED_AVATAR_MIME_TYPE },
            update: { data: encoded, mimeType: STORED_AVATAR_MIME_TYPE },
          },
        },
      },
    });
    await this.maybeAwardProfileCompleted(userId, user);
    return toUserDto(user);
  }

  async deleteAvatar(userId: string): Promise<UserResponseDto> {
    const [, user] = await this.prisma.$transaction([
      this.prisma.userAvatar.deleteMany({ where: { userId } }),
      this.prisma.user.update({
        where: { id: userId },
        include: USER_DTO_INCLUDE,
        data: { avatarUpdatedAt: null },
      }),
    ]);
    return toUserDto(user);
  }

  /**
   * Full portable dump of the account's data (GDPR "download my data"), one
   * an hour per account: one call fans out into two dozen unbounded queries.
   * Counted here, once the route's re-auth check has passed, rather than by
   * a route throttle: that one ran before the check, so a call refused for
   * re-auth used up the hour and the confirmed retry got a 429.
   */
  async exportData(
    userId: string,
    now = Date.now(),
  ): Promise<UserDataExportResponseDto> {
    for (const [id, at] of this.lastFullExportAt) {
      if (now - at >= FULL_EXPORT_INTERVAL_MS) this.lastFullExportAt.delete(id);
    }

    if (this.lastFullExportAt.has(userId)) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        ErrorCode.UserExportTooSoon,
      );
    }

    this.lastFullExportAt.set(userId, now);

    try {
      return await this.dataExport.buildExport(userId);
    } catch (err) {
      // A failed export didn't give the user their data: no reason to make
      // them wait the hour out.
      this.lastFullExportAt.delete(userId);
      throw err;
    }
  }

  /**
   * Flat per-domain CSV, meant for migrating to another tool rather than the
   * GDPR dump above. Deliberately not gated by `enabledDomains` — a domain the
   * user hid from their own nav is still theirs to export.
   */
  async exportCsv(
    userId: string,
    domainParam: string,
  ): Promise<CsvExportResponseDto> {
    const domain = parseEnumParam(domainParam, Object.values(Domain), "domain");
    return { csv: await this.csvExport.buildCsv(userId, domain) };
  }

  /**
   * The user's real plan (not gated by `premium-features` — see
   * `EntitlementService#isEffectivelyPremium`) so the web can decide what to
   * lock: `showLock = flag on && !isPremium`.
   */
  async getMyEntitlement(userId: string): Promise<EntitlementDto> {
    return { isPremium: await this.entitlements.hasPremium(userId) };
  }

  /** Written once: an answer already given is never replaced. */
  async setAcquisitionSource(
    userId: string,
    { source, other }: SetAcquisitionSourceDto,
  ): Promise<UserResponseDto> {
    if (!asksAcquisitionSource(this.config)) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.UserAcquisitionSourceDisabled,
      );
    }

    if (other !== undefined && source !== AcquisitionSource.OTHER) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
      );
    }

    // Written once. The row may not exist yet: creating it takes the answer;
    // an existing one only takes it while it has none.
    const answer = {
      acquisitionSource: source,
      acquisitionSourceOther: other?.trim() || null,
    };
    const created = await this.prisma.userOnboarding.createMany({
      data: [{ userId, ...answer }],
      skipDuplicates: true,
    });
    const { count } =
      created.count > 0
        ? created
        : await this.prisma.userOnboarding.updateMany({
            where: { userId, acquisitionSource: null },
            data: answer,
          });

    if (count === 0) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.UserAcquisitionSourceAlreadySet,
      );
    }

    return this.getMe(userId);
  }

  async completeOnboarding(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        onboarding: {
          upsert: {
            create: { onboardedAt: new Date() },
            update: { onboardedAt: new Date() },
          },
        },
      },
    });
    return toUserDto(user);
  }

  /**
   * Records re-acceptance of the current CGU (LK-C03) — the blocking
   * app/+layout.svelte prompt shown when acceptedTermsVersion no longer
   * matches LEGAL_VERSION.
   */
  async acceptTerms(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        consent: {
          upsert: {
            create: {
              acceptedTermsAt: new Date(),
              acceptedTermsVersion: LEGAL_VERSION,
            },
            update: {
              acceptedTermsAt: new Date(),
              acceptedTermsVersion: LEGAL_VERSION,
            },
          },
        },
      },
    });
    return toUserDto(user);
  }

  /**
   * Stores the home grid as sent, only pulled back inside the grid: a widget
   * overflowing the right edge slides left, and a repeated id keeps its first
   * widget. Overlaps are left alone — the web compacts on every render.
   */
  async setHomeLayout(
    userId: string,
    body: HomeLayoutBody,
  ): Promise<UserResponseDto> {
    const seen = new Set<string>();
    const widgets = body.widgets
      .filter((widget) => {
        if (seen.has(widget.id)) return false;
        seen.add(widget.id);
        return true;
      })
      .map((widget) => ({
        ...widget,
        x: Math.min(widget.x, HOME_GRID_COLUMNS - widget.w),
      }));
    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        preferences: upsertPreferences({
          homeLayout: toHomeLayoutJson({ widgets }),
        }),
      },
    });
    return toUserDto(user);
  }

  /** Stores the phone home's widgets in order, a repeated id keeping its first. */
  async setHomePhoneLayout(
    userId: string,
    body: HomePhoneLayoutBody,
  ): Promise<UserResponseDto> {
    const seen = new Set<string>();
    const widgets = body.widgets.filter((widget) => {
      if (seen.has(widget.id)) return false;
      seen.add(widget.id);
      return true;
    });
    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        preferences: upsertPreferences({
          homePhoneLayout: toHomeLayoutJson({ widgets }),
        }),
      },
    });
    return toUserDto(user);
  }

  /** Back to the phone default, built on the web from the enabled domains. */
  async resetHomePhoneLayout(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        preferences: upsertPreferences({ homePhoneLayout: Prisma.DbNull }),
      },
    });
    return toUserDto(user);
  }

  /** Back to the default grid, which follows the enabled domains again. */
  async resetHomeLayout(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: { preferences: upsertPreferences({ homeLayout: Prisma.DbNull }) },
    });
    return toUserDto(user);
  }

  async updateMe(userId: string, dto: UpdateUserDto): Promise<UserResponseDto> {
    if (dto.birthDate && new Date(dto.birthDate) > new Date()) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.UserBirthDateFuture,
        undefined,
        "Birth date cannot be in the future",
      );
    }

    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        birthDate: true,
        preferences: {
          select: {
            allowAdultContent: true,
            notifyNewsletter: true,
            alertPrefs: true,
          },
        },
      },
    });

    if (!current) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.UserAccountNotFound,
        undefined,
        "User not found",
      );
    }

    const currentPrefs = preferencesOf(current.preferences);

    // Proof-of-consent timestamp (GDPR art. 7(1)): only stamped on the
    // false → true transition, never overwritten afterwards (a later opt-out
    // leaves it as the historical record of when consent was last given).
    const optingIn =
      dto.notifyNewsletter === true && !currentPrefs.notifyNewsletter;
    // Withdrawing consent is dated too (art. 7(3)), separately.
    const optingOut =
      dto.notifyNewsletter === false && currentPrefs.notifyNewsletter;
    const consentStamp = optingIn
      ? { newsletterOptInAt: new Date() }
      : optingOut
        ? { newsletterOptOutAt: new Date() }
        : undefined;

    const nextBirthDate =
      dto.birthDate === undefined
        ? current.birthDate
        : dto.birthDate === null
          ? null
          : new Date(dto.birthDate);

    let nextAllowAdultContent =
      dto.allowAdultContent ?? currentPrefs.allowAdultContent;

    if (nextAllowAdultContent && !isAdult(nextBirthDate)) {
      if (dto.allowAdultContent === true) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.UserAdultContentRequiresBirthDate,
          undefined,
          "Adult content requires a birth date confirming the account is 18+",
        );
      }

      // The birth date changed under a previously-enabled flag: turn it off quietly.
      nextAllowAdultContent = false;
    }

    const alertPrefs = dto.alertPrefs
      ? mergeAlertPrefs(readAlertPrefs(currentPrefs.alertPrefs), dto.alertPrefs)
      : undefined;

    if (alertPrefs === null) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
        undefined,
        "alertPrefs names an alert or channel that has no setting",
      );
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        displayName: dto.displayName,
        birthDate: nextBirthDate,
        preferences: upsertPreferences({
          allowAdultContent: nextAllowAdultContent,
          notifyEmail: dto.notifyEmail,
          notifyPush: dto.notifyPush,
          notifyNewsletter: dto.notifyNewsletter,
          alertPrefs,
          defaultReviewVisibility: dto.defaultReviewVisibility,
          defaultListVisibility: dto.defaultListVisibility,
          hideProgression: dto.hideProgression,
          chatShowPresence: dto.chatShowPresence,
          chatShowReadReceipts: dto.chatShowReadReceipts,
          chatShareWatchProviders: dto.chatShareWatchProviders,
          feedbackWidget: dto.feedbackWidget,
          spoilerSensitivity: dto.spoilerSensitivity,
          domainOrder: dto.domainOrder,
          watchRegion: dto.watchRegion,
          watchProviderIds: dto.watchProviderIds,
          listenServices: dto.listenServices,
        }),
        consent: consentStamp
          ? { upsert: { create: consentStamp, update: consentStamp } }
          : undefined,
        // A new consent gets a new unsubscribe link (minted at the next
        // send): the ones in emails from before it stop working.
        urlTokens: optingIn
          ? {
              upsert: {
                create: {},
                update: { newsletterUnsubscribeToken: null },
              },
            }
          : undefined,
        timezone: dto.timezone,
        enabledDomains: dto.enabledDomains,
        // Empty string clears the bio back to null.
        bio: dto.bio === undefined ? undefined : dto.bio || null,
        locale: dto.locale as string,
      },
    });
    await this.maybeAwardProfileCompleted(userId, user);
    return toUserDto(user);
  }

  /**
   * Credits `PROFILE_COMPLETED` once both a bio and an avatar are set —
   * called after every update to either. `XpService.award` is already
   * idempotent (it swallows the unique-constraint error on a repeat), so
   * this doesn't need to check beforehand whether it already fired.
   */
  private async maybeAwardProfileCompleted(
    userId: string,
    user: Pick<User, "avatarUpdatedAt" | "bio">,
  ): Promise<void> {
    if (user.avatarUpdatedAt && user.bio?.trim()) {
      await this.xp.award(userId, XpReason.PROFILE_COMPLETED, userId);
      // complete_profile is one of the onboarding checklist's steps
      // (OnboardingService) — this method's own condition is exactly that
      // step's own check.
      this.events.emitToUser(userId, RealtimeEvent.ONBOARDING_UPDATED);
    }
  }

  /**
   * Requires the current password, since email doubles as the login
   * identifier. Doesn't change the email yet — sends a confirmation code to
   * the new address; see confirmEmailChange().
   */
  async changeEmail(userId: string, dto: ChangeEmailDto): Promise<void> {
    const current = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    if (dto.newEmail === current.email) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.UserEmailAlreadyCurrent,
        undefined,
        "This is already your current email address",
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.newEmail },
      select: { id: true },
    });

    if (existing && existing.id !== userId) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.UserEmailAlreadyExists,
        undefined,
        "An account with this email already exists",
      );
    }

    const code = randomNumericCode(OTP_CODE_LENGTH);
    await this.prisma.$transaction([
      this.prisma.emailChangeRequest.deleteMany({ where: { userId } }),
      this.prisma.emailChangeRequest.create({
        data: {
          userId,
          newEmail: dto.newEmail,
          codeHash: sha256Hex(code),
          expiresAt: new Date(Date.now() + EMAIL_CHANGE_TTL_MINUTES * 60_000),
        },
      }),
    ]);
    await this.mail.sendRequired(
      "emailChangeCode",
      { email: dto.newEmail, locale: current.locale },
      code,
    );
  }

  async confirmEmailChange(
    userId: string,
    dto: ConfirmEmailChangeDto,
    userAgent?: string,
  ): Promise<UserResponseDto> {
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!current) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.UserAccountNotFound,
        undefined,
        "User not found",
      );
    }

    const stored = await this.prisma.emailChangeRequest.findFirst({
      where: { userId },
    });

    const matches =
      stored &&
      stored.codeHash === sha256Hex(dto.code) &&
      stored.expiresAt >= new Date();

    if (!stored || !matches) {
      if (stored) {
        if (stored.attempts + 1 >= MAX_EMAIL_CHANGE_ATTEMPTS) {
          await this.prisma.emailChangeRequest.deleteMany({
            where: { userId },
          });
        } else {
          await this.prisma.emailChangeRequest.update({
            where: { id: stored.id },
            data: { attempts: { increment: 1 } },
          });
        }
      }

      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.UserEmailChangeCodeInvalid,
        undefined,
        "Invalid or expired code",
      );
    }

    // The address was free when the code was sent; another account may have
    // taken it since. That's the conflict the request itself would report.
    const [user] = await this.prisma
      .$transaction([
        this.prisma.user.update({
          where: { id: userId },
          include: USER_DTO_INCLUDE,
          data: { email: stored.newEmail },
        }),
        this.prisma.emailChangeRequest.deleteMany({ where: { userId } }),
      ])
      .catch((err: unknown) => {
        if (!isUniqueViolation(err, "email")) throw err;
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.UserEmailAlreadyExists,
        );
      });
    const occurredAt = await this.security.record({
      type: "EMAIL_CHANGED",
      userId,
      detail: `${current.email} → ${stored.newEmail}`,
      userAgent,
    });
    const { email: oldEmail, locale } = current;
    const { newEmail } = stored;
    await Promise.all([
      this.mail.send(
        "emailChangedOld",
        { email: oldEmail, locale },
        newEmail,
        occurredAt,
      ),
      this.mail.send(
        "emailChangedNew",
        { email: newEmail, locale },
        oldEmail,
        occurredAt,
      ),
    ]);
    return toUserDto(user);
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    userAgent?: string,
  ): Promise<void> {
    const current = await this.requireVerifiedUser(userId, dto.currentPassword);

    if (await bcrypt.compare(dto.newPassword, current.passwordHash)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.UserPasswordSameAsCurrent,
        undefined,
        "New password must be different from the current password",
      );
    }

    if (await this.hibp.isPasswordPwned(dto.newPassword)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthPasswordBreached,
        undefined,
        "This password has appeared in a known data breach — please choose a different one",
      );
    }

    await revokeSessionsWith(this.sessionDeps, { userId }, [
      this.prisma.user.update({
        where: { id: userId },
        include: USER_DTO_INCLUDE,
        data: {
          passwordHash: await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS),
        },
      }),
    ]);
    const occurredAt = await this.security.record({
      type: "PASSWORD_CHANGED",
      userId,
      userAgent,
    });
    await this.mail.send(
      "passwordChanged",
      { email: current.email, locale: current.locale },
      await this.apiKeys.reviewAfterPasswordChange(userId),
      occurredAt,
    );
  }

  /**
   * Live preview of what deleting the account would do, for the confirmation
   * modal — every category is always present, even at 0 rows, so the summary
   * reads as exhaustive. Mirrors the `onDelete` behaviour in the Prisma schema and
   * AccountDeletionService: owned rows cascade away; what other members can
   * see (reviews, comments, items added to their lists) is detached
   * (SetNull) instead; lists with editors change hands.
   */
  async deletionSummary(
    userId: string,
  ): Promise<AccountDeletionSummaryResponseDto> {
    const own = { userId };
    const [
      sessions,
      user,
      library,
      episodeWatches,
      movieRewatches,
      games,
      gamePlaythroughs,
      gameSessions,
      books,
      bookReadings,
      bookSessions,
      readingGoals,
      sessionTimers,
      music,
      musicRelistens,
      soloLists,
      listMemberships,
      listMutes,
      follows,
      blocks,
      reviewVotes,
      commentReactions,
      activityReactions,
      notifications,
      activity,
      achievements,
      savedViews,
      visibilitySettings,
      devices,
      apiKeys,
      passkeys,
      recoveryCodes,
      pushSubscriptions,
      emailChanges,
      emailedLinks,
      premiumPlans,
      subscriptions,
      reviews,
      reviewRevisions,
      comments,
      listItemsAdded,
      reports,
      imports,
      securityEvents,
      moderationDecisions,
      removedContentCopies,
      sharedLists,
    ] = await Promise.all([
      this.prisma.refreshToken.count({ where: own }),
      this.prisma.userMfa.findUnique({
        where: { userId },
        select: { totpEnabled: true, emailEnabled: true },
      }),
      this.prisma.mediaEntry.count({ where: own }),
      this.prisma.episodeWatch.count({ where: own }),
      this.prisma.movieReplay.count({ where: { mediaEntry: own } }),
      this.prisma.gameEntry.count({ where: own }),
      this.prisma.gamePlaythrough.count({ where: { gameEntry: own } }),
      this.prisma.gameSession.count({ where: { gameEntry: own } }),
      this.prisma.bookEntry.count({ where: own }),
      this.prisma.bookReading.count({ where: { bookEntry: own } }),
      this.prisma.bookSession.count({ where: { bookEntry: own } }),
      this.prisma.readingGoal.count({ where: own }),
      this.prisma.sessionTimer.count({ where: own }),
      this.prisma.musicEntry.count({ where: own }),
      this.prisma.musicRelisten.count({ where: { musicEntry: own } }),
      this.prisma.list.count({ where: { userId, members: { none: {} } } }),
      this.prisma.listMember.count({ where: own }),
      this.prisma.listNotificationMute.count({ where: own }),
      this.prisma.follow.count({
        where: { OR: [{ followerId: userId }, { followeeId: userId }] },
      }),
      this.prisma.block.count({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      }),
      this.prisma.reviewVote.count({ where: own }),
      this.prisma.commentReaction.count({ where: own }),
      this.prisma.activityReaction.count({ where: own }),
      this.prisma.notification.count({ where: own }),
      this.prisma.activityEvent.count({ where: own }),
      this.prisma.userAchievement.count({ where: own }),
      this.prisma.savedView.count({ where: own }),
      this.prisma.visibilitySetting.count({ where: own }),
      this.prisma.userDevice.count({ where: own }),
      this.prisma.apiKey.count({ where: own }),
      this.prisma.webauthnCredential.count({ where: own }),
      this.prisma.mfaRecoveryCode.count({ where: own }),
      this.prisma.pushSubscription.count({ where: own }),
      this.prisma.emailChangeRequest.count({ where: own }),
      this.prisma.userToken.count({ where: own }),
      this.prisma.userEntitlement.count({
        where: { userId, plan: "PREMIUM" },
      }),
      this.prisma.subscription.count({ where: own }),
      this.prisma.review.count({ where: own }),
      this.prisma.reviewRevision.count({ where: { review: own } }),
      this.prisma.comment.count({ where: { authorId: userId } }),
      // Items in the account's own solo lists go with those lists.
      this.prisma.listItem.count({
        where: {
          addedById: userId,
          NOT: { list: { userId, members: { none: {} } } },
        },
      }),
      this.prisma.report.count({ where: { reporterId: userId } }),
      this.prisma.importRun.count({ where: own }),
      this.prisma.securityEvent.count({ where: own }),
      this.prisma.moderationDecision.count({
        where: { subjectUserId: userId },
      }),
      this.prisma.moderationDecision.count({
        where: { subjectUserId: userId, contentSnapshot: { not: null } },
      }),
      this.prisma.list.findMany({
        where: { userId, members: { some: {} } },
        orderBy: { title: "asc" },
        select: {
          title: true,
          members: {
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { user: { select: { displayName: true } } },
          },
        },
      }),
    ]);

    const twoFactor =
      Number(user?.totpEnabled ?? false) +
      Number(user?.emailEnabled ?? false) +
      recoveryCodes;

    return {
      sessions,
      deleted: [
        { category: "LIBRARY", count: library },
        { category: "EPISODE_WATCHES", count: episodeWatches },
        { category: "MOVIE_REWATCHES", count: movieRewatches },
        { category: "GAMES", count: games },
        { category: "GAME_PLAYTHROUGHS", count: gamePlaythroughs },
        { category: "GAME_SESSIONS", count: gameSessions },
        { category: "BOOKS", count: books },
        { category: "BOOK_READINGS", count: bookReadings },
        { category: "BOOK_SESSIONS", count: bookSessions },
        { category: "READING_GOALS", count: readingGoals },
        { category: "SESSION_TIMER", count: sessionTimers },
        { category: "MUSIC", count: music },
        { category: "MUSIC_RELISTENS", count: musicRelistens },
        { category: "LISTS", count: soloLists },
        { category: "LIST_MEMBERSHIPS", count: listMemberships },
        { category: "LIST_MUTES", count: listMutes },
        { category: "FOLLOWS", count: follows },
        { category: "BLOCKS", count: blocks },
        {
          category: "REACTIONS",
          count: reviewVotes + commentReactions + activityReactions,
        },
        { category: "NOTIFICATIONS", count: notifications },
        { category: "ACTIVITY", count: activity },
        { category: "PROGRESSION", count: achievements },
        { category: "SAVED_VIEWS", count: savedViews },
        { category: "VISIBILITY_SETTINGS", count: visibilitySettings },
        { category: "DEVICES", count: devices },
        { category: "API_KEYS", count: apiKeys },
        { category: "PASSKEYS", count: passkeys },
        { category: "TWO_FACTOR", count: twoFactor },
        { category: "PUSH_SUBSCRIPTIONS", count: pushSubscriptions },
        { category: "PENDING_REQUESTS", count: emailChanges + emailedLinks },
        { category: "PREMIUM", count: premiumPlans + subscriptions },
        { category: "REVIEW_REVISIONS", count: reviewRevisions },
      ],
      anonymized: [
        { category: "REVIEWS", count: reviews },
        { category: "COMMENTS", count: comments },
        { category: "LIST_ITEMS_ADDED", count: listItemsAdded },
        { category: "REPORTS", count: reports },
        { category: "IMPORTS", count: imports },
      ],
      transferredLists: sharedLists.map((list) => ({
        title: list.title,
        newOwner: list.members[0].user.displayName,
      })),
      kept: [
        { category: "SECURITY_EVENTS", count: securityEvents },
        { category: "MODERATION_DECISIONS", count: moderationDecisions },
        { category: "REMOVED_CONTENT_COPIES", count: removedContentCopies },
      ],
    };
  }

  /** Live check backing the debounced availability hint in the username form. */
  async checkUsernameAvailability(
    userId: string,
    value?: string,
  ): Promise<UsernameAvailabilityResponseDto> {
    if (!value) {
      return { available: false };
    }

    const existing = await this.prisma.user.findUnique({
      where: { username: value.trim().toLowerCase() },
      select: { id: true },
    });
    return { available: !existing || existing.id === userId };
  }

  /** Re-validates uniqueness server-side — the debounced check is a hint, not the source of truth. */
  async updateUsername(
    userId: string,
    dto: UpdateUsernameDto,
  ): Promise<UserResponseDto> {
    const existing = await this.prisma.user.findUnique({
      where: { username: dto.username },
      select: { id: true },
    });

    if (existing && existing.id !== userId) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.UserUsernameTaken,
        undefined,
        "This username is already taken",
      );
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: { username: dto.username },
    });
    return toUserDto(user);
  }

  /**
   * Loads the account and re-confirms its password, which a password change
   * still asks for itself on top of any recent confirmation.
   */
  private async requireVerifiedUser(
    userId: string,
    currentPassword: string,
  ): Promise<User> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
    });

    if (!user) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.UserAccountNotFound,
        undefined,
        "User not found",
      );
    }

    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthCurrentPasswordIncorrect,
        undefined,
        "Current password is incorrect",
      );
    }

    return user;
  }
}
