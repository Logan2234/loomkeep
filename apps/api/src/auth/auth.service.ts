import type { Locale } from "@loomkeep/shared/catalog";
import { ErrorCode, LEGAL_VERSION } from "@loomkeep/shared/catalog";
import type { ListenService, MfaMethod } from "@loomkeep/shared/contracts";
import { RealtimeEvent } from "@loomkeep/shared/contracts";
import { NotificationType } from "@loomkeep/shared/enums";
import { deviceLabel, profilePath } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { JwtService } from "@nestjs/jwt";
import type { Prisma, User } from "@prisma/client";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import * as bcrypt from "bcryptjs";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { ApiKeysService } from "../api-keys/api-keys.service";
import { AppException } from "../common/app.exception";
import { randomOtpCode, randomToken, sha256Hex } from "../common/crypto.util";
import { DAY_MS, utcDateKey } from "../common/date.util";
import { normalizeEmail } from "../common/email.util";
import { HibpService } from "../common/hibp.service";
import {
  isRecordNotFound,
  isUniqueViolation,
} from "../common/prisma-error.util";
import { primaryWebOrigin } from "../common/web-origin.util";
import { EventsGateway } from "../events/events.gateway";
import {
  instanceSetting,
  isHostedConfig,
  selfHostSetting,
} from "../instance-settings/instance-settings.store";
import { MailService } from "../mail/mail.service";
import { AdminAlertService } from "../notifications/admin-alert.service";
import { readAlertPrefs } from "../notifications/alert-prefs.util";
import { NotificationService } from "../notifications/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { SecurityEventService } from "../security/security-event.service";
import { avatarUrl } from "../users/avatar.util";
import type { UserResponseDto } from "../users/dto/user-response.dto";
import { readHomeLayout, readHomePhoneLayout } from "../users/home-layout.util";
import { preferencesOf } from "../users/preferences.util";
import { assertNotSuspended, isSuspended } from "../users/suspension.util";
import { randomUsernameSuffix, slugifyUsername } from "../users/username.util";
import type { AuthTokens, RefreshedTokens } from "./auth-tokens.types";
import { PersonalInvitationAcceptedEvent } from "./auth.events";
import type { JwtPayload } from "./decorators/current-user.decorator";
import type { LoginResponseDto } from "./dto/login-response.dto";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import type { SessionResponseDto } from "./dto/session-response.dto";
import type { WebauthnLoginOptionsResultDto } from "./dto/webauthn-login-options-response.dto";
import type { WebauthnMfaOptionsResultDto } from "./dto/webauthn-mfa-options-response.dto";
import { InvitationService } from "./invitation.service";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_ACCESS_AUDIENCE,
  JWT_ALGORITHM,
  JWT_ISSUER,
  JWT_REFRESH_AUDIENCE,
  REFRESH_REUSE_GRACE_MS,
  REFRESH_TOKEN_TTL_DAYS,
} from "./jwt.constants";
import {
  MFA_FACTORS_SELECT,
  mfaFactorsOf,
  type MfaFactors,
} from "./mfa-factors.util";
import { MfaService } from "./mfa.service";
import { isRegistrationOpenFor } from "./registration.config";
import { SessionCacheService } from "./session-cache.service";
import { TurnstileService } from "./turnstile.service";
import { WebauthnService } from "./webauthn.service";

const RESET_TOKEN_TTL_MINUTES = 60;
const VERIFY_TOKEN_TTL_HOURS = 24;
export const BCRYPT_ROUNDS = 12;
/**
 * Compared against when the login identifier doesn't match any account, so
 * the response time no longer depends on whether it exists — without
 * this, login()'s `||` short-circuit skipped bcrypt.compare() entirely for an
 * unknown identifier, answering in a fraction of the ~250ms a real account
 * takes and making account enumeration trivial by timing alone.
 */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  "loomkeep-timing-equalizer",
  BCRYPT_ROUNDS,
);
const MFA_CHALLENGE_TTL_MINUTES = 10;
const MFA_EMAIL_CODE_TTL_MINUTES = 10;
const MAX_MFA_CHALLENGE_ATTEMPTS = 5;
/**
 * Per account, on top of the per-challenge cap above: a new challenge is one
 * password sign-in away, so 5 tries per challenge alone allowed ~50 code
 * guesses a minute from each IP. After this many locked challenges within
 * the window, codes are refused until the cool-off has passed since the
 * latest one — at most 15 guesses an hour, and the owner gets the lock email.
 */
const MFA_ACCOUNT_LOCK_THRESHOLD = 3;
const MFA_ACCOUNT_LOCK_WINDOW_MS = 60 * 60_000;
const MFA_ACCOUNT_LOCK_MS = 15 * 60_000;
/**
 * Failed passwords on one account (or one unknown identifier) within the
 * window, past which each try waits 1 s, 2 s, 4 s… after the last failure,
 * up to the cap. A slowdown rather than a lock: anyone could otherwise lock
 * a member out by failing on purpose.
 */
const LOGIN_SLOWDOWN_AFTER = 5;
const LOGIN_SLOWDOWN_WINDOW_MS = 15 * 60_000;
const LOGIN_SLOWDOWN_MAX_MS = 15 * 60_000;

export interface AuthResult {
  user: UserResponseDto;
  tokens: AuthTokens;
}

type LoginResult =
  | Extract<LoginResponseDto, { mfaRequired: true }>
  | ({ mfaRequired: false } & AuthResult);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mail: MailService,
    private readonly security: SecurityEventService,
    private readonly turnstile: TurnstileService,
    private readonly hibp: HibpService,
    private readonly mfa: MfaService,
    private readonly webauthn: WebauthnService,
    private readonly sessionCache: SessionCacheService,
    private readonly events: EventsGateway,
    private readonly invitations: InvitationService,
    private readonly eventBus: EventEmitter2,
    private readonly apiKeys: ApiKeysService,
    private readonly notifications: NotificationService,
    private readonly adminAlerts: AdminAlertService,
  ) {}

  async register(
    dto: RegisterDto,
    userAgent?: string,
    ip?: string,
    acceptLanguage?: string,
  ): Promise<AuthResult> {
    // An invitation is what lets a sign-up through a closed instance — so it
    // is checked first, and only its absence falls back on the global switch.
    const invitation = dto.inviteToken
      ? await this.invitations.findRedeemableFor(dto.inviteToken, dto.email)
      : null;

    if (
      !invitation &&
      !(await isRegistrationOpenFor(this.prisma, this.configService, dto.email))
    ) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.AuthRegistrationDisabled,
      );
    }

    // loomkeep.app's texts, or the ones a self-hosting operator points at:
    // with neither there is nothing to accept.
    const hosted = isHostedConfig(this.configService);
    const asksTerms =
      hosted ||
      !!selfHostSetting(this.configService, "termsUrl") ||
      !!selfHostSetting(this.configService, "privacyUrl");

    if (asksTerms && !dto.acceptedTerms) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthTermsRequired,
      );
    }

    if (!(await this.turnstile.verify(dto.turnstileToken, ip))) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthAntiBotVerificationFailed,
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    // A known trade-off: unlike login and reset, sign-up says the address is
    // taken, as most sites do, rather than answer "check your inbox" for an
    // account that already exists. Turnstile and the per-IP throttle are what
    // keep it from being used to test a list of addresses.
    if (existing) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.AuthEmailAlreadyExists,
      );
    }

    if (await this.hibp.isPasswordPwned(dto.password)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthPasswordBreached,
      );
    }

    // An address-bound invitation reached this mailbox (or someone who knows
    // it), which is what the verification email would otherwise prove.
    const emailVerified = Boolean(invitation?.email);
    const data: Prisma.UserUncheckedCreateInput = {
      email: dto.email,
      passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
      displayName: dto.displayName,
      username: await this.generateUniqueUsername(dto.displayName),
      locale: dto.locale ?? detectLocale(acceptLanguage),
      consent: {
        create: {
          acceptedTermsAt: asksTerms ? new Date() : null,
          // Only loomkeep.app's texts have versions to re-accept.
          acceptedTermsVersion: hosted ? LEGAL_VERSION : null,
          certifiedAgeAt: new Date(),
        },
      },
      // Every account has its preferences row, at the schema defaults.
      preferences: { create: {} },
      mfa: { create: {} },
      lastActiveAt: new Date(),
      emailVerified,
      invitationId: invitation?.id,
    };
    let user: User;

    try {
      user = invitation
        ? await this.prisma.$transaction(async (tx) => {
            await this.invitations.claim(tx, invitation.id);
            return tx.user.create({ data });
          })
        : await this.prisma.user.create({ data });
    } catch (err) {
      // The findUnique() email check above doesn't prevent two concurrent
      // registrations for the same email from both passing it and racing to
      // create() — the second hits the unique constraint here instead. Only
      // fold that into the expected AuthEmailAlreadyExists path when the
      // email itself collided; `username` (generated by
      // generateUniqueUsername) can independently collide under the same
      // race, and that's a distinct, much rarer failure that shouldn't be
      // reported to the user as "email already taken".
      if (isUniqueViolation(err, "email")) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.AuthEmailAlreadyExists,
        );
      }

      throw err;
    }

    const recipient = { email: user.email, locale: user.locale };
    await this.mail.send("welcome", recipient, user.displayName);

    if (!emailVerified) {
      const verifyToken = await this.issueUserToken(
        user.id,
        "EMAIL_VERIFICATION",
        VERIFY_TOKEN_TTL_HOURS * 60 * 60_000,
      );
      await this.mail.send("verifyEmail", recipient, verifyToken);
    }

    await this.security.record({
      type: "USER_REGISTERED",
      userId: user.id,
      userAgent,
    });
    // Seed this device so it isn't flagged as "new" on the user's next login.
    await this.recordDevice(user.id, userAgent);
    await this.announceArrival(user, invitation?.createdById ?? null);

    if (invitation?.personal && invitation.createdById) {
      await this.eventBus.emitAsync(
        PersonalInvitationAcceptedEvent.NAME,
        new PersonalInvitationAcceptedEvent(invitation.createdById, user.id),
      );
    }

    const promoted = await this.ensureAdminRole(user);
    return {
      user: toUserDto(await this.withDtoParts(promoted)),
      tokens: await this.startSession(promoted, userAgent),
    };
  }

  /**
   * Tells whoever sent the invitation, and the administrators, that someone
   * joined. Best-effort: the account exists either way.
   */
  private async announceArrival(
    user: User,
    inviterId: string | null,
  ): Promise<void> {
    try {
      if (inviterId) {
        const copy = await this.notifications.copyFor(inviterId);
        await this.notifications.create({
          userId: inviterId,
          type: NotificationType.INVITATION_ACCEPTED,
          title: user.displayName,
          body: copy.invitationAccepted,
          url: instanceSetting(this.configService, "socialEnabled")
            ? profilePath(user.username)
            : null,
          dedupeKey: `invitation-accepted:${user.id}`,
          actorId: user.id,
          data: {
            actorUsername: user.username,
            actorDisplayName: user.displayName,
          },
        });
      }

      await this.adminAlerts.notify("ADMIN_NEW_USER", {
        email: (admin) =>
          this.mail.send("adminNewUser", admin, user.displayName),
        push: (copy) => ({
          ...copy.adminAlerts.newUser(user.displayName),
          url: "/app/admin/users",
        }),
      });
    } catch (err) {
      this.logger.error(`Arrival alerts failed for ${user.id}`, err);
    }
  }

  /** Consumes an email-verification link. Informational only — nothing is gated on it. */
  async verifyEmail(token: string): Promise<void> {
    const stored = await this.prisma.userToken.findUnique({
      where: { tokenHash: sha256Hex(token) },
    });

    if (
      !stored ||
      stored.type !== "EMAIL_VERIFICATION" ||
      stored.expiresAt < new Date()
    ) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidVerificationToken,
      );
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: stored.userId },
        data: { emailVerified: true },
      }),
      this.prisma.userToken.deleteMany({
        where: { userId: stored.userId, type: "EMAIL_VERIFICATION" },
      }),
    ]);
    this.events.emitToUser(stored.userId, RealtimeEvent.EMAIL_VERIFIED);

    // The ADMIN_EMAIL account waited for this to be promoted; don't make it
    // sign in again first.
    const verified = await this.prisma.user.findUnique({
      where: { id: stored.userId },
    });
    if (verified) await this.ensureAdminRole(verified);
  }

  /**
   * Re-sends the email-verification link, replacing any previous token —
   * the admin "renvoyer l'email de vérification" action. Verification is
   * informational only (see verifyEmail()), so an already-verified account
   * has nothing to resend.
   */
  async resendVerificationEmail(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AuthAccountNotFound,
      );
    }

    if (user.emailVerified) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthAlreadyVerified,
      );
    }

    const verifyToken = await this.issueUserToken(
      user.id,
      "EMAIL_VERIFICATION",
      VERIFY_TOKEN_TTL_HOURS * 60 * 60_000,
    );
    await this.mail.sendRequired(
      "verifyEmail",
      { email: user.email, locale: user.locale },
      verifyToken,
    );
  }

  /** Accepts either the email or the username as the login identifier. */
  async login(
    dto: LoginDto,
    userAgent?: string,
    ip?: string,
  ): Promise<LoginResult> {
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.identifier }, { username: dto.identifier }] },
      include: { mfa: { select: MFA_FACTORS_SELECT } },
    });

    await this.assertNotSlowedDown(user?.id ?? null, dto.identifier);

    const passwordOk = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!user || !passwordOk) {
      await this.security.record({
        type: "LOGIN_FAILED",
        userId: user?.id ?? null,
        identifier: dto.identifier,
        userAgent,
      });
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidCredentials,
      );
    }

    assertNotSuspended(user, this.selfHostContact());

    const webauthnAllowed = await this.webauthn.hasCredentials(user.id);

    const factors = mfaFactorsOf(user.mfa);

    if (factors.totp || factors.email || webauthnAllowed) {
      return this.startMfaChallenge(user, factors, webauthnAllowed);
    }

    const result = await this.completeLogin(user, userAgent, ip);
    return { mfaRequired: false, ...result };
  }

  /**
   * Refuses a try, before any password check, while the account's recent
   * failures still make it wait. An unknown identifier counts its own
   * failures: answering otherwise would tell which ones are accounts.
   */
  private async assertNotSlowedDown(
    userId: string | null,
    identifier: string,
  ): Promise<void> {
    const now = Date.now();
    const failures = await this.prisma.securityEvent.findMany({
      where: {
        type: "LOGIN_FAILED",
        ...(userId ? { userId } : { userId: null, identifier }),
        createdAt: { gt: new Date(now - LOGIN_SLOWDOWN_WINDOW_MS) },
      },
      orderBy: { createdAt: "desc" },
      // Past this many the wait is at its cap: no need to read further.
      take:
        LOGIN_SLOWDOWN_AFTER +
        Math.ceil(Math.log2(LOGIN_SLOWDOWN_MAX_MS / 1000)),
      select: { createdAt: true },
    });
    if (failures.length < LOGIN_SLOWDOWN_AFTER) return;

    const wait = Math.min(
      1000 * 2 ** (failures.length - LOGIN_SLOWDOWN_AFTER),
      LOGIN_SLOWDOWN_MAX_MS,
    );
    const remaining = failures[0].createdAt.getTime() + wait - now;
    if (remaining <= 0) return;

    throw new AppException(
      HttpStatus.TOO_MANY_REQUESTS,
      ErrorCode.AuthLoginSlowedDown,
      { retryAfterSeconds: Math.ceil(remaining / 1000) },
    );
  }

  /**
   * Creates the pending-MFA record after a successful password check. The
   * email code is only sent right away when email is the *sole* method —
   * if TOTP or WebAuthn is also available, sending eagerly would burn a
   * send for a code the user might never use (they may well pick TOTP or
   * their security key instead). In that case the code is only
   * generated/sent once the user actually picks "email" at the
   * method-choice step (see resendMfaEmailCode(), reused for both the
   * initial send and any later resend).
   */
  private async startMfaChallenge(
    user: User,
    factors: MfaFactors,
    webauthnAllowed: boolean,
  ): Promise<Extract<LoginResponseDto, { mfaRequired: true }>> {
    let emailCodeHash: string | undefined;
    let emailCodeExpiresAt: Date | undefined;

    if (factors.email && !factors.totp && !webauthnAllowed) {
      const code = randomOtpCode();
      emailCodeHash = sha256Hex(code);
      emailCodeExpiresAt = new Date(
        Date.now() + MFA_EMAIL_CODE_TTL_MINUTES * 60_000,
      );
      await this.mail.sendRequired(
        "mfaEmailCode",
        { email: user.email, locale: user.locale },
        code,
      );
    }

    const challenge = await this.prisma.mfaLoginChallenge.create({
      data: {
        userId: user.id,
        totpAllowed: factors.totp,
        emailAllowed: factors.email,
        emailCodeHash,
        emailCodeExpiresAt,
        expiresAt: new Date(Date.now() + MFA_CHALLENGE_TTL_MINUTES * 60_000),
      },
    });

    const availableMethods: MfaMethod[] = [
      ...(factors.totp ? (["totp"] as const) : []),
      ...(factors.email ? (["email"] as const) : []),
      ...(webauthnAllowed ? (["webauthn"] as const) : []),
      "recovery",
    ];

    return {
      mfaRequired: true,
      challengeId: challenge.id,
      availableMethods,
    };
  }

  /** Regenerates and re-sends the email code for a pending challenge, extending its window. */
  async resendMfaEmailCode(challengeId: string): Promise<void> {
    const challenge = await this.prisma.mfaLoginChallenge.findUnique({
      where: { id: challengeId },
      include: { user: true },
    });

    if (
      !challenge ||
      !challenge.emailAllowed ||
      challenge.expiresAt < new Date()
    ) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidMfaChallenge,
      );
    }

    const code = randomOtpCode();
    await this.prisma.mfaLoginChallenge.update({
      where: { id: challenge.id },
      data: {
        emailCodeHash: sha256Hex(code),
        emailCodeExpiresAt: new Date(
          Date.now() + MFA_EMAIL_CODE_TTL_MINUTES * 60_000,
        ),
      },
    });
    await this.mail.sendRequired(
      "mfaEmailCode",
      { email: challenge.user.email, locale: challenge.user.locale },
      code,
    );
  }

  /**
   * Verifies a pending login MFA challenge, trying TOTP, then the emailed
   * code, then a recovery code — whichever the challenge allows. On success,
   * consumes the challenge and completes the session exactly like a
   * non-MFA login would have.
   */
  async verifyMfaLogin(
    challengeId: string,
    rawCode: string,
    userAgent?: string,
    ip?: string,
  ): Promise<AuthResult> {
    const challenge = await this.prisma.mfaLoginChallenge.findUnique({
      where: { id: challengeId },
      include: {
        user: { include: { mfa: { select: { totpSecretEnc: true } } } },
      },
    });

    if (!challenge || challenge.expiresAt < new Date()) {
      if (challenge) {
        await this.prisma.mfaLoginChallenge.delete({
          where: { id: challenge.id },
        });
      }

      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidMfaChallenge,
      );
    }

    await this.assertMfaAccountNotLocked(challenge.userId);

    const attempts = await this.consumeMfaAttempt(challenge.id);

    if (attempts === null) {
      return this.lockMfaChallenge(challenge.id, challenge.userId, userAgent);
    }

    const totpVerified =
      challenge.totpAllowed &&
      /^\d{6}$/.test(rawCode) &&
      !!challenge.user.mfa?.totpSecretEnc &&
      (await this.mfa.acceptTotpCode(
        challenge.userId,
        challenge.user.mfa.totpSecretEnc,
        rawCode,
      )) === "accepted";
    const emailVerified =
      challenge.emailAllowed &&
      challenge.emailCodeHash !== null &&
      challenge.emailCodeExpiresAt !== null &&
      challenge.emailCodeExpiresAt >= new Date() &&
      // Both sides are hex-encoded SHA-256 digests (sha256Hex()), so they're
      // always the same length — timingSafeEqual can't throw here the way it
      // would on attacker-controlled input, hence no length guard.
      timingSafeEqual(
        Buffer.from(challenge.emailCodeHash),
        Buffer.from(sha256Hex(rawCode)),
      );
    const recoveryVerified =
      !totpVerified &&
      !emailVerified &&
      (await this.mfa.verifyRecoveryCode(challenge.userId, rawCode));

    if (!totpVerified && !emailVerified && !recoveryVerified) {
      if (attempts >= MAX_MFA_CHALLENGE_ATTEMPTS) {
        return this.lockMfaChallenge(challenge.id, challenge.userId, userAgent);
      }

      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthMfaInvalidCode,
      );
    }

    await this.prisma.mfaLoginChallenge.delete({ where: { id: challenge.id } });

    if (recoveryVerified) {
      await this.security.record({
        type: "MFA_RECOVERY_CODE_USED",
        userId: challenge.userId,
        userAgent,
      });
    }

    return this.completeLogin(challenge.user, userAgent, ip);
  }

  /**
   * Takes one attempt on a pending challenge before its code is checked, and
   * returns how many it has used — null once they're all spent. A single
   * conditional write, so parallel guesses on the same challenge each take
   * their own attempt: reading `attempts` and incrementing it afterwards let
   * N concurrent requests all see the same count and all be evaluated.
   */
  private async consumeMfaAttempt(challengeId: string): Promise<number | null> {
    try {
      const { attempts } = await this.prisma.mfaLoginChallenge.update({
        where: {
          id: challengeId,
          attempts: { lt: MAX_MFA_CHALLENGE_ATTEMPTS },
        },
        data: { attempts: { increment: 1 } },
        select: { attempts: true },
      });
      return attempts;
    } catch (err) {
      if (isRecordNotFound(err)) return null;
      throw err;
    }
  }

  /**
   * Refuses codes while the account cools off: see MFA_ACCOUNT_LOCK_THRESHOLD.
   * Read from the MFA_CHALLENGE_LOCKED trail lockMfaChallenge() writes. A
   * security key isn't guessable and stays usable meanwhile.
   */
  private async assertMfaAccountNotLocked(userId: string): Promise<void> {
    const now = Date.now();
    const locks = await this.prisma.securityEvent.findMany({
      where: {
        userId,
        type: "MFA_CHALLENGE_LOCKED",
        createdAt: { gt: new Date(now - MFA_ACCOUNT_LOCK_WINDOW_MS) },
      },
      orderBy: { createdAt: "desc" },
      take: MFA_ACCOUNT_LOCK_THRESHOLD,
      select: { createdAt: true },
    });

    if (
      locks.length >= MFA_ACCOUNT_LOCK_THRESHOLD &&
      now - locks[0].createdAt.getTime() < MFA_ACCOUNT_LOCK_MS
    ) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        ErrorCode.AuthMfaAccountLocked,
      );
    }
  }

  /** Ends a challenge whose attempts are spent: the login has to start over. */
  private async lockMfaChallenge(
    challengeId: string,
    userId: string,
    userAgent?: string,
  ): Promise<never> {
    await this.prisma.mfaLoginChallenge.deleteMany({
      where: { id: challengeId },
    });
    await this.security.record({
      type: "MFA_CHALLENGE_LOCKED",
      userId,
      userAgent,
    });
    throw new AppException(
      HttpStatus.UNAUTHORIZED,
      ErrorCode.AuthMfaTooManyAttempts,
    );
  }

  /** Options for the WebAuthn 2nd factor of a pending (password-verified) login challenge. */
  async startWebauthnMfaChallenge(
    challengeId: string,
  ): Promise<WebauthnMfaOptionsResultDto> {
    const challenge = await this.prisma.mfaLoginChallenge.findUnique({
      where: { id: challengeId },
    });

    if (!challenge || challenge.expiresAt < new Date()) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidMfaChallenge,
      );
    }

    return this.webauthn.createMfaChallenge(challenge.userId, challenge.id);
  }

  /** Verifies the WebAuthn 2nd factor and completes the login, mirroring verifyMfaLogin(). */
  async verifyWebauthnMfaLogin(
    webauthnChallengeId: string,
    response: AuthenticationResponseJSON,
    userAgent?: string,
    ip?: string,
  ): Promise<AuthResult> {
    const { user, mfaLoginChallengeId } =
      await this.webauthn.verifyLoginAssertion(webauthnChallengeId, response);

    if (!mfaLoginChallengeId) {
      // Shouldn't happen — the MFA-step endpoint only ever creates challenges
      // linked to an MfaLoginChallenge — but fail closed rather than complete
      // a login this challenge was never meant to authorize.
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidMfaChallenge,
      );
    }

    await this.prisma.mfaLoginChallenge.deleteMany({
      where: { id: mfaLoginChallengeId },
    });
    return this.completeLogin(user, userAgent, ip);
  }

  /**
   * Options for a passwordless login — no password check at all, gated on
   * `passwordlessEnabled`. Always answers with options, decoys for an
   * identifier that isn't eligible: mirrors login()'s DUMMY_PASSWORD_HASH
   * enumeration guard.
   */
  passwordlessLoginOptions(
    identifier: string,
  ): Promise<WebauthnLoginOptionsResultDto> {
    return this.webauthn.passwordlessOptions(identifier);
  }

  /** Verifies a passwordless login's WebAuthn assertion and completes it directly — the key itself is the whole factor, there's no separate MFA step. */
  async passwordlessLoginVerify(
    webauthnChallengeId: string,
    response: AuthenticationResponseJSON,
    userAgent?: string,
    ip?: string,
  ): Promise<AuthResult> {
    const { user } = await this.webauthn.verifyLoginAssertion(
      webauthnChallengeId,
      response,
    );
    return this.completeLogin(user, userAgent, ip);
  }

  /** Promotion, device recording, activity touch, and session issuance shared by login() and verifyMfaLogin(). */
  private async completeLogin(
    user: User,
    userAgent?: string,
    ip?: string,
  ): Promise<AuthResult> {
    // Also covers passkey logins, which never go through the password check.
    assertNotSuspended(user, this.selfHostContact());
    const promoted = await this.ensureAdminRole(user);
    const isNewDevice = await this.recordDevice(promoted.id, userAgent);
    await this.touchActivity(promoted.id);
    const tokens = await this.startSession(promoted, userAgent);

    if (isNewDevice) {
      const occurredAt = await this.security.record({
        type: "NEW_DEVICE_LOGIN",
        userId: promoted.id,
        userAgent,
      });
      await this.mail.send(
        "newDeviceLogin",
        {
          email: promoted.email,
          locale: promoted.locale,
          timezone: promoted.timezone,
        },
        deviceLabel(userAgent),
        ip ?? null,
        occurredAt,
      );
    }

    return { user: toUserDto(await this.withDtoParts(promoted)), tokens };
  }

  /**
   * Rotates the refresh token in place: the presented one is consumed and the
   * session row is updated (new token/jti, bumped lastUsedAt) rather than
   * replaced, so the device keeps its identity and original createdAt.
   *
   * The token presented last stays good until its successor is presented:
   * a phone that closes the app before saving the new cookie, or loses the
   * answer, comes back with it. Only a token whose successor was used reads
   * as stolen.
   */
  async refresh(refreshToken: string): Promise<RefreshedTokens> {
    try {
      await this.jwtService.verifyAsync(refreshToken, {
        secret: this.configService.getOrThrow<string>("JWT_REFRESH_SECRET"),
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_REFRESH_AUDIENCE,
      });
    } catch {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidRefreshToken,
      );
    }

    // Expired ConsumedRefreshToken rows are purged daily with the other
    // spent credentials (SecurityEventService.purgeExpiredCredentials), not
    // here: a global DELETE on every rotation of every session.
    const tokenHash = sha256Hex(refreshToken);
    const stored = await this.findSession(tokenHash);

    if (!stored) {
      const consumed = await this.prisma.consumedRefreshToken.findUnique({
        where: { tokenHash },
        select: { sessionId: true, createdAt: true },
      });

      // Consumed a moment ago: another tab of the same browser, refreshing
      // at the same instant — its new cookies are already this tab's too.
      if (
        consumed &&
        Date.now() - consumed.createdAt.getTime() < REFRESH_REUSE_GRACE_MS
      ) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.AuthRefreshSuperseded,
        );
      }

      // Replayed later than that: taken as a stolen token, the whole
      // session goes.
      if (consumed) await this.endSession(consumed.sessionId);

      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidRefreshToken,
      );
    }

    if (stored.expiresAt < new Date()) {
      await this.endSession(stored.id);
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidRefreshToken,
      );
    }

    if (isSuspended(stored.user)) {
      await this.endSession(stored.id);
      assertNotSuspended(stored.user, this.selfHostContact());
    }

    const signed = await this.signTokens(stored.user, stored.id);

    // Rotated a moment ago, most likely by another tab: rotating again would
    // void the refresh cookie that tab just received.
    if (
      stored.tokenHash !== tokenHash &&
      Date.now() - stored.lastUsedAt.getTime() < REFRESH_REUSE_GRACE_MS
    ) {
      return { accessToken: signed.accessToken };
    }

    const rotated = await this.prisma.$transaction(async (tx) => {
      const update = await tx.refreshToken.updateMany({
        where: { id: stored.id, tokenHash: stored.tokenHash },
        data: {
          previousTokenHash: tokenHash,
          tokenHash: sha256Hex(signed.refreshToken),
          jti: signed.jti,
          expiresAt: signed.expiresAt,
          lastUsedAt: new Date(),
        },
      });

      // A concurrent refresh rotated it between the read above and this
      // write — the same race the grace window covers, milliseconds apart.
      if (update.count !== 1) return false;

      await tx.consumedRefreshToken.create({
        data: {
          sessionId: stored.id,
          tokenHash: stored.tokenHash,
          expiresAt: stored.expiresAt,
        },
      });
      await tx.user.update({
        where: { id: stored.user.id },
        data: { lastActiveAt: new Date(), inactivityWarningSentAt: null },
      });
      return true;
    });

    if (!rotated) return { accessToken: signed.accessToken };

    return {
      accessToken: signed.accessToken,
      refreshToken: signed.refreshToken,
    };
  }

  /**
   * Ends a session for good: its row, its cached "still live" answer (or the
   * access token keeps working up to SessionCacheService's TTL) and its open
   * socket (or it keeps receiving pushes until the token expires).
   */
  private async endSession(sessionId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({ where: { id: sessionId } });
    this.sessionCache.invalidate(sessionId);
    this.events.disconnectSession(sessionId);
  }

  /** Invalidates one refresh token (logout on the current device). */
  async logout(refreshToken: string): Promise<void> {
    const session = await this.findSession(sha256Hex(refreshToken));
    if (session) await this.endSession(session.id);
  }

  /** The session `tokenHash` opens, as its current token or the one before. */
  private async findSession(tokenHash: string) {
    const include = { user: true };
    return (
      (await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
        include,
      })) ??
      (await this.prisma.refreshToken.findUnique({
        where: { previousTokenHash: tokenHash },
        include,
      }))
    );
  }

  /**
   * Every signed-in device for this user, most-recently-active first.
   * Expired tokens are dead (refresh() already rejects them) but were never
   * removed, so they'd otherwise pile up here as phantom "connected" devices
   * across app restarts — prune them first.
   */
  async listSessions(
    userId: string,
    currentSessionId?: string,
  ): Promise<SessionResponseDto[]> {
    await this.prisma.refreshToken.deleteMany({
      where: { userId, expiresAt: { lt: new Date() } },
    });

    const sessions = await this.prisma.refreshToken.findMany({
      where: { userId },
      orderBy: { lastUsedAt: "desc" },
    });
    return sessions.map((s) => ({
      id: s.id,
      jti: s.jti,
      isCurrent: s.id === currentSessionId,
      userAgent: s.userAgent,
      createdAt: s.createdAt.toISOString(),
      lastUsedAt: s.lastUsedAt.toISOString(),
    }));
  }

  /** Revokes one session by id, scoped to its owner so ids can't be guessed across users. */
  async revokeSession(userId: string, sessionId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: { id: sessionId, userId },
    });
    this.sessionCache.invalidate(sessionId);
    this.events.disconnectSession(sessionId);
  }

  /** Revokes every session except the current device. */
  async revokeOtherSessions(
    userId: string,
    currentSessionId: string,
  ): Promise<void> {
    const where = { userId, id: { not: currentSessionId } };
    // Fetched before deleting so the ids can be evicted from the session
    // cache below (see SessionCacheService) — deleteMany() alone doesn't
    // report which rows it removed.
    const others = await this.prisma.refreshToken.findMany({
      where,
      select: { id: true },
    });
    await this.prisma.refreshToken.deleteMany({ where });
    const ids = others.map((s) => s.id);
    this.sessionCache.invalidateAll(ids);
    ids.forEach((id) => this.events.disconnectSession(id));
  }

  /** Revokes every session for an account, no exception — the admin "forcer la déconnexion" action. */
  async revokeAllSessions(userId: string): Promise<void> {
    const sessions = await this.prisma.refreshToken.findMany({
      where: { userId },
      select: { id: true },
    });
    await this.prisma.refreshToken.deleteMany({ where: { userId } });
    const ids = sessions.map((s) => s.id);
    this.sessionCache.invalidateAll(ids);
    ids.forEach((id) => this.events.disconnectSession(id));
  }

  /**
   * Generates a fresh reset token for the account, invalidating any previous
   * one, and emails it as a link. Silently no-ops when the email doesn't
   * match an account, so the controller's response shape doesn't leak which
   * emails are registered.
   */
  async requestPasswordReset(
    email: string,
    { required = false } = {},
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) return;

    const token = await this.issueUserToken(
      user.id,
      "PASSWORD_RESET",
      RESET_TOKEN_TTL_MINUTES * 60_000,
    );

    // An administrator sending the link waits for it, and sees a failure.
    if (required) {
      await this.mail.sendRequired(
        "passwordResetLink",
        { email: user.email, locale: user.locale },
        token,
      );
      return;
    }

    // Not awaited: the SMTP round-trip only happens for an existing account,
    // so waiting on it made the response time tell whether one exists.
    void this.mail
      .send(
        "passwordResetLink",
        { email: user.email, locale: user.locale },
        token,
      )
      .catch((err: unknown) =>
        this.logger.error("Password reset email failed", err),
      );
  }

  /**
   * The same link as requestPasswordReset's, handed to an admin to pass on by
   * other means. Only where the instance has no way to e-mail it: it lets
   * whoever holds it set the account's password.
   */
  async issuePasswordResetUrl(
    userId: string,
  ): Promise<{ url: string; username: string }> {
    if (this.mail.isConfigured()) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.AdminResetLinkMailConfigured,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true },
    });

    if (!user) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);
    }

    const token = await this.issueUserToken(
      user.id,
      "PASSWORD_RESET",
      RESET_TOKEN_TTL_MINUTES * 60_000,
    );
    const origin = primaryWebOrigin(
      this.configService.get<string>("WEB_ORIGIN"),
    );

    return {
      url: `${origin}/reset-password?token=${token}`,
      username: user.username,
    };
  }

  /**
   * Consumes a reset token: sets the new password and revokes every existing
   * session (the password may have been reset because it leaked).
   */
  async resetPassword(
    token: string,
    newPassword: string,
    userAgent?: string,
  ): Promise<void> {
    const stored = await this.prisma.userToken.findUnique({
      where: { tokenHash: sha256Hex(token) },
      include: { user: true },
    });

    if (
      !stored ||
      stored.type !== "PASSWORD_RESET" ||
      stored.expiresAt < new Date()
    ) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthInvalidResetToken,
      );
    }

    if (await this.hibp.isPasswordPwned(newPassword)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthPasswordBreached,
      );
    }

    // Fetched before the transaction below deletes them, so their ids can be
    // evicted from the session cache (see SessionCacheService) once revoked.
    const sessions = await this.prisma.refreshToken.findMany({
      where: { userId: stored.userId },
      select: { id: true },
    });

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: stored.userId },
        data: { passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS) },
      }),
      this.prisma.userToken.deleteMany({
        where: { userId: stored.userId, type: "PASSWORD_RESET" },
      }),
      this.prisma.refreshToken.deleteMany({
        where: { userId: stored.userId },
      }),
    ]);
    const ids = sessions.map((s) => s.id);
    this.sessionCache.invalidateAll(ids);
    ids.forEach((id) => this.events.disconnectSession(id));
    const occurredAt = await this.security.record({
      type: "PASSWORD_RESET",
      userId: stored.userId,
      userAgent,
    });
    await this.mail.send(
      "passwordChanged",
      {
        email: stored.user.email,
        locale: stored.user.locale,
        timezone: stored.user.timezone,
      },
      await this.apiKeys.reviewAfterPasswordChange(stored.userId),
      occurredAt,
    );
  }

  /**
   * Self-host bootstrap: grants the `ADMIN` role to the account whose email
   * matches `ADMIN_EMAIL`. Idempotent, and run on register *and* every login
   * so it also promotes an account created before the env var was set.
   * Hosted mode leaves `ADMIN_EMAIL` unset — there admin is granted per-account
   * from the admin panel instead.
   *
   * With registration open, anyone could sign up first with that address, so
   * the address must be verified — but only where it can be: an instance
   * without SMTP can't send the link, and requiring it there would leave the
   * operator with no way to become admin.
   */
  /** `user` with the related rows toUserDto reads. */
  private async withDtoParts(user: User): Promise<UserForDto> {
    const parts = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        consent: true,
        onboarding: true,
        preferences: true,
        mfa: { select: MFA_FACTORS_SELECT },
      },
    });
    return { ...user, ...parts };
  }

  /** Whom a refused member of a self-host can write to. */
  private selfHostContact(): string | undefined {
    return isHostedConfig(this.configService)
      ? undefined
      : instanceSetting(this.configService, "supportEmail") || undefined;
  }

  private async ensureAdminRole(user: User): Promise<User> {
    const adminEmail = this.configService.get<string>("ADMIN_EMAIL");

    // Stored emails are normalized (see normalizeEmail); only the env value
    // still needs folding, since nothing validates how the operator typed it.
    if (!adminEmail || user.email !== normalizeEmail(adminEmail)) {
      return user;
    }

    if (user.role === "ADMIN") {
      return user;
    }

    if (!user.emailVerified && this.mail.isConfigured()) {
      return user;
    }

    return this.prisma.user.update({
      where: { id: user.id },
      data: { role: "ADMIN" },
    });
  }

  /** Slugifies `seed` into a username, appending a random suffix on collision. */
  private async generateUniqueUsername(seed: string): Promise<string> {
    const base = slugifyUsername(seed);

    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate =
        attempt === 0 ? base : `${base}${randomUsernameSuffix(4)}`;
      const existing = await this.prisma.user.findUnique({
        where: { username: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
    }

    return `${base}${randomUsernameSuffix(8)}`;
  }

  /** Signs a fresh access/refresh pair. Persistence is the caller's job. */
  private async signTokens(
    user: User,
    sessionId: string,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    jti: string;
    expiresAt: Date;
  }> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      sid: sessionId,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>("JWT_ACCESS_SECRET"),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: JWT_ACCESS_AUDIENCE,
    });
    // jti makes each refresh token unique even when issued within the same second,
    // and identifies the session row.
    const jti = randomUUID();
    const refreshToken = await this.jwtService.signAsync(
      { sub: user.id, jti },
      {
        secret: this.configService.getOrThrow<string>("JWT_REFRESH_SECRET"),
        expiresIn: REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
        algorithm: JWT_ALGORITHM,
        issuer: JWT_ISSUER,
        audience: JWT_REFRESH_AUDIENCE,
      },
    );

    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * DAY_MS);
    return { accessToken, refreshToken, jti, expiresAt };
  }

  /**
   * Bumps `User.lastActiveAt` and clears any pending inactivity warning.
   * Called on register, login and refresh, so a session kept alive
   * purely by silent refresh (no re-entered credentials) still counts as
   * activity.
   */
  private async touchActivity(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastActiveAt: new Date(), inactivityWarningSentAt: null },
    });
  }

  /**
   * Upserts the (userId, deviceKey) row for this browser, where deviceKey is
   * the normalized browser+OS label rather than the raw User-Agent — a
   * version bump (Chrome 139 -> 140) shouldn't read as a new device. Returns
   * whether this is the first time this device has been seen, so the caller
   * can decide whether to raise a new-device alert.
   */
  private async recordDevice(
    userId: string,
    userAgent?: string,
  ): Promise<boolean> {
    const deviceKey = deviceLabel(userAgent) ?? "unknown";
    const existing = await this.prisma.userDevice.findUnique({
      where: { userId_deviceKey: { userId, deviceKey } },
    });

    if (existing) {
      await this.prisma.userDevice.update({
        where: { id: existing.id },
        data: {
          userAgent: userAgent ?? existing.userAgent,
          lastSeenAt: new Date(),
        },
      });
      return false;
    }

    try {
      await this.prisma.userDevice.create({
        data: { userId, deviceKey, userAgent: userAgent ?? null },
      });
    } catch (err) {
      // Two sign-ins from the same browser at once (a double submit, two
      // tabs): the other one recorded the device first, and already owns the
      // new-device alert. Failing here would fail the login itself.
      if (!isUniqueViolation(err)) throw err;
      return false;
    }

    return true;
  }

  /**
   * Opens a new session (login/register): signs tokens and stores the
   * refresh token's row. Earlier sessions of the same browser are left in
   * place: they expire on their own, or are ended from Settings › Security.
   */
  private async startSession(
    user: User,
    userAgent?: string,
  ): Promise<AuthTokens> {
    const sessionId = randomUUID();
    const signed = await this.signTokens(user, sessionId);
    await this.prisma.refreshToken.create({
      data: {
        id: sessionId,
        userId: user.id,
        tokenHash: sha256Hex(signed.refreshToken),
        jti: signed.jti,
        userAgent: userAgent ?? null,
        expiresAt: signed.expiresAt,
        // Signing in is the strongest proof there is: sensitive actions
        // right after it don't ask again.
        reauthenticatedAt: new Date(),
      },
    });
    return {
      accessToken: signed.accessToken,
      refreshToken: signed.refreshToken,
    };
  }

  private async issueUserToken(
    userId: string,
    type: "EMAIL_VERIFICATION" | "PASSWORD_RESET",
    ttlMs: number,
  ): Promise<string> {
    const token = randomToken(32, "hex");
    await this.prisma.$transaction([
      this.prisma.userToken.deleteMany({ where: { userId, type } }),
      this.prisma.userToken.create({
        data: {
          userId,
          type,
          tokenHash: sha256Hex(token),
          expiresAt: new Date(Date.now() + ttlMs),
        },
      }),
    ]);
    return token;
  }
}

/** First tag of the Accept-Language header, "fr" if it starts with "fr", "en" otherwise (covers "no header" too). */
function detectLocale(acceptLanguage?: string): string {
  const first = acceptLanguage?.split(",")[0]?.trim().toLowerCase();
  return first?.startsWith("fr") ? "fr" : "en";
}

/** What toUserDto reads besides the User row. */
export const USER_DTO_INCLUDE = {
  consent: true,
  onboarding: true,
  preferences: true,
  mfa: { select: MFA_FACTORS_SELECT },
} satisfies Prisma.UserInclude;

export type UserForDto = Prisma.UserGetPayload<{
  include: typeof USER_DTO_INCLUDE;
}>;

export function toUserDto(user: UserForDto): UserResponseDto {
  const prefs = preferencesOf(user.preferences);
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    birthDate: user.birthDate ? utcDateKey(user.birthDate) : null,
    allowAdultContent: prefs.allowAdultContent,
    notifyEmail: prefs.notifyEmail as UserResponseDto["notifyEmail"],
    notifyPush: prefs.notifyPush as UserResponseDto["notifyPush"],
    notifyNewsletter: prefs.notifyNewsletter,
    alertPrefs: readAlertPrefs(prefs.alertPrefs),
    timezone: user.timezone,
    emailVerified: user.emailVerified,
    role: user.role,
    enabledDomains: user.enabledDomains,
    bio: user.bio,
    defaultReviewVisibility:
      prefs.defaultReviewVisibility as UserResponseDto["defaultReviewVisibility"],
    defaultListVisibility:
      prefs.defaultListVisibility as UserResponseDto["defaultListVisibility"],
    profileAccess: user.profileAccess as UserResponseDto["profileAccess"],
    discoverable: user.discoverable,
    locale: user.locale as Locale,
    createdAt: user.createdAt.toISOString(),
    avatarUrl: avatarUrl(user),
    onboardedAt: user.onboarding?.onboardedAt?.toISOString() ?? null,
    acquisitionSource: (user.onboarding?.acquisitionSource ??
      null) as UserResponseDto["acquisitionSource"],
    acceptedTermsVersion: user.consent?.acceptedTermsVersion ?? null,
    mfaTotpEnabled: mfaFactorsOf(user.mfa).totp,
    mfaEmailEnabled: mfaFactorsOf(user.mfa).email,
    hideProgression: prefs.hideProgression,
    chatShowPresence: prefs.chatShowPresence,
    chatShowReadReceipts: prefs.chatShowReadReceipts,
    chatShareWatchProviders: prefs.chatShareWatchProviders,
    feedbackWidget: prefs.feedbackWidget,
    spoilerSensitivity:
      prefs.spoilerSensitivity as UserResponseDto["spoilerSensitivity"],
    domainOrder: prefs.domainOrder as UserResponseDto["domainOrder"],
    watchRegion: prefs.watchRegion,
    watchProviderIds: prefs.watchProviderIds,
    listenServices: prefs.listenServices as ListenService[],
    homeLayout: readHomeLayout(prefs.homeLayout),
    homePhoneLayout: readHomePhoneLayout(prefs.homePhoneLayout),
    deletionScheduledFor: user.deletionScheduledFor?.toISOString() ?? null,
  };
}
