import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { User, WebauthnCredential } from "@prisma/client";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { createHmac } from "node:crypto";
import { AppException } from "../common/app.exception";
import { androidAppOrigins, webOrigins } from "../common/web-origin.util";
import { EventsGateway } from "../events/events.gateway";
import { notificationCopy } from "../notifications/notification-copy";
import { PrismaService } from "../prisma/prisma.service";
import { SecurityEventService } from "../security/security-event.service";
import type { RemoveWebauthnCredentialResultDto } from "../users/dto/remove-webauthn-credential-response.dto";
import type { RenameWebauthnCredentialResultDto } from "../users/dto/rename-webauthn-credential-response.dto";
import type { WebauthnCredentialResponseDto } from "../users/dto/webauthn-credential-response.dto";
import type { WebauthnRegistrationOptionsResponseDto } from "../users/dto/webauthn-registration-options-response.dto";
import type { WebauthnRegistrationVerifyDto } from "../users/dto/webauthn-registration-verify.dto";
import type { WebauthnLoginOptionsResultDto } from "./dto/webauthn-login-options-response.dto";
import type { WebauthnMfaOptionsResultDto } from "./dto/webauthn-mfa-options-response.dto";
import { MfaService } from "./mfa.service";
import { SessionCacheService } from "./session-cache.service";
import { otherSessions, revokeSessionsWith } from "./session-revocation.util";

const RP_NAME = "Loomkeep";
/** Ceremony window — matches the other short-lived challenge tables (MfaLoginChallenge, EmailChangeRequest). */
const CHALLENGE_TTL_MINUTES = 5;
/** Credential id lengths (bytes) real authenticators issue — platform passkeys, security keys. */
const DECOY_ID_BYTES = [16, 20, 32, 64];
const DECOY_TRANSPORTS: AuthenticatorTransportHint[][] = [
  ["internal", "hybrid"],
  ["hybrid", "internal"],
  ["usb", "nfc"],
  ["internal"],
];

/**
 * One or two credential descriptors derived from `identifier` alone: the
 * same identifier always gets the same decoys, so asking twice can't tell a
 * decoy from a real account's keys.
 */
function decoyCredentials(
  identifier: string,
  secret: string,
): { credentialId: string; transports: string[] }[] {
  const seed = createHmac("sha256", secret)
    .update(`webauthn-decoy:${identifier.trim().toLowerCase()}`)
    .digest();
  return Array.from({ length: 1 + (seed[0] % 2) }, (_, i) => {
    const bytes = Buffer.concat([
      createHmac("sha256", seed).update(`${i}:a`).digest(),
      createHmac("sha256", seed).update(`${i}:b`).digest(),
    ]);
    return {
      credentialId: bytes
        .subarray(0, DECOY_ID_BYTES[seed[1 + i] % DECOY_ID_BYTES.length])
        .toString("base64url"),
      transports: DECOY_TRANSPORTS[seed[3 + i] % DECOY_TRANSPORTS.length],
    };
  });
}

export interface VerifiedWebauthnLogin {
  user: User;
  /** Set when this assertion was the 2nd factor of an already password-verified login. */
  mfaLoginChallengeId: string | null;
}

@Injectable()
export class WebauthnService {
  private readonly logger = new Logger(WebauthnService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly security: SecurityEventService,
    private readonly mfa: MfaService,
    private readonly sessionCache: SessionCacheService,
    private readonly events: EventsGateway,
  ) {}

  /** What revokeSessionsWith reaches. */
  private get sessionDeps() {
    return {
      prisma: this.prisma,
      sessionCache: this.sessionCache,
      events: this.events,
    };
  }

  /** WEB_ORIGIN is the browser-facing origin (comma-separated) — see main.ts's CORS setup. Its hostname doubles as the WebAuthn RP ID, so self-hosters need no extra config. */
  private origins(): string[] {
    return webOrigins(this.configService.getOrThrow<string>("WEB_ORIGIN"));
  }

  private rpID(): string {
    return new URL(this.origins()[0]).hostname;
  }

  private expectedOrigins(): string[] {
    return [
      ...this.origins(),
      ...androidAppOrigins(this.configService.get<string>("ANDROID_APP_LINKS")),
    ];
  }

  async hasCredentials(userId: string): Promise<boolean> {
    const count = await this.prisma.webauthnCredential.count({
      where: { userId },
    });
    return count > 0;
  }

  async listCredentials(
    userId: string,
  ): Promise<WebauthnCredentialResponseDto[]> {
    const rows = await this.prisma.webauthnCredential.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map(toCredentialDto);
  }

  async getStatus(userId: string): Promise<{
    webauthnCredentials: WebauthnCredentialResponseDto[];
    passwordlessEnabled: boolean;
  }> {
    const [webauthnCredentials, mfa] = await Promise.all([
      this.listCredentials(userId),
      this.prisma.userMfa.findUnique({
        where: { userId },
        select: { passwordlessEnabled: true },
      }),
    ]);
    return {
      webauthnCredentials,
      passwordlessEnabled: mfa?.passwordlessEnabled ?? false,
    };
  }

  async registrationOptions(
    userId: string,
    email: string,
    displayName: string,
  ): Promise<WebauthnRegistrationOptionsResponseDto> {
    const existing = await this.prisma.webauthnCredential.findMany({
      where: { userId },
      select: { credentialId: true, transports: true },
    });

    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: this.rpID(),
      userID: new TextEncoder().encode(userId),
      userName: email,
      userDisplayName: displayName,
      attestationType: "none",
      excludeCredentials: existing.map((c) => ({
        id: c.credentialId,
        transports: c.transports as AuthenticatorTransportHint[],
      })),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
    });

    const challenge = await this.prisma.webauthnChallenge.create({
      data: {
        userId,
        challenge: options.challenge,
        expiresAt: new Date(Date.now() + CHALLENGE_TTL_MINUTES * 60_000),
      },
    });

    return { webauthnChallengeId: challenge.id, options };
  }

  async verifyRegistration(
    userId: string,
    dto: WebauthnRegistrationVerifyDto,
  ): Promise<{
    credential: WebauthnCredentialResponseDto;
    recoveryCodes?: string[];
  }> {
    const challenge = await this.prisma.webauthnChallenge.findUnique({
      where: { id: dto.webauthnChallengeId },
    });

    if (
      !challenge ||
      challenge.userId !== userId ||
      challenge.expiresAt < new Date()
    ) {
      if (challenge) {
        await this.prisma.webauthnChallenge.delete({
          where: { id: challenge.id },
        });
      }

      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthWebauthnChallengeExpired,
      );
    }

    let verification;

    try {
      verification = await verifyRegistrationResponse({
        response: dto.response as RegistrationResponseJSON,
        expectedChallenge: challenge.challenge,
        expectedOrigin: this.expectedOrigins(),
        expectedRPID: this.rpID(),
      });
    } catch (error) {
      this.logger.warn(`Passkey registration rejected: ${String(error)}`);
      verification = { verified: false } as const;
    }

    await this.prisma.webauthnChallenge.delete({ where: { id: challenge.id } });

    if (!verification.verified) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthWebauthnVerificationFailed,
      );
    }

    const { credential, credentialDeviceType, credentialBackedUp } =
      verification.registrationInfo;
    // Named in the owner's own language: the default lands in the database and
    // is shown back to them in settings. Read straight from the copy table
    // rather than injecting NotificationService for one label.
    const owner = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { locale: true },
    });
    const copy = notificationCopy(owner?.locale);

    const row = await this.prisma.webauthnCredential.create({
      data: {
        userId,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey),
        counter: BigInt(credential.counter),
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        transports: credential.transports ?? [],
        name: dto.name.trim() || copy.securityKey,
      },
    });

    await this.security.record({
      type: "MFA_WEBAUTHN_ADDED",
      userId,
      detail: row.name,
    });

    // A passkey is just as valid a "first MFA method" as TOTP/email — the
    // account needs the same fallback in case the key is lost or breaks.
    const recoveryCodes = await this.mfa.ensureRecoveryCodes(userId);

    return { credential: toCredentialDto(row), recoveryCodes };
  }

  async removeCredential(
    userId: string,
    credentialId: string,
    currentSessionId?: string,
  ): Promise<RemoveWebauthnCredentialResultDto> {
    const row = await this.prisma.webauthnCredential.findUnique({
      where: { id: credentialId },
    });

    if (!row || row.userId !== userId) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AuthWebauthnCredentialNotFound,
      );
    }

    await this.prisma.webauthnCredential.delete({ where: { id: row.id } });
    await this.security.record({
      type: "MFA_WEBAUTHN_REMOVED",
      userId,
      detail: row.name,
    });

    const remaining = await this.prisma.webauthnCredential.count({
      where: { userId },
    });
    let passwordlessDisabled = false;

    if (remaining === 0) {
      const { count } = await this.prisma.userMfa.updateMany({
        where: { userId, passwordlessEnabled: true },
        data: { passwordlessEnabled: false },
      });

      if (count > 0) {
        await this.security.record({
          type: "MFA_PASSWORDLESS_DISABLED",
          userId,
        });
        passwordlessDisabled = true;
      }
    }

    // Removing a credential — like disabling any other MFA method — should
    // invalidate other sessions that were relying on it.
    await revokeSessionsWith(
      this.sessionDeps,
      otherSessions(userId, currentSessionId),
    );

    return { passwordlessDisabled };
  }

  /**
   * Relabelling is not a security-changing action (unlike add/remove), so it
   * skips the identity confirmation those require.
   */
  async renameCredential(
    userId: string,
    credentialId: string,
    name: string,
  ): Promise<RenameWebauthnCredentialResultDto> {
    const row = await this.prisma.webauthnCredential.findUnique({
      where: { id: credentialId },
    });

    if (!row || row.userId !== userId) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AuthWebauthnCredentialNotFound,
      );
    }

    const trimmed = name.trim();
    const updated = await this.prisma.webauthnCredential.update({
      where: { id: row.id },
      data: { name: trimmed || row.name },
    });

    await this.security.record({
      type: "MFA_WEBAUTHN_RENAMED",
      userId,
      detail: `${row.name} → ${updated.name}`,
    });

    return { credential: toCredentialDto(updated) };
  }

  async setPasswordless(
    userId: string,
    enabled: boolean,
    currentSessionId?: string,
  ): Promise<void> {
    if (enabled && !(await this.hasCredentials(userId))) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthPasswordlessRequiresCredential,
      );
    }

    await revokeSessionsWith(
      this.sessionDeps,
      otherSessions(userId, currentSessionId),
      [
        this.prisma.userMfa.upsert({
          where: { userId },
          create: { userId, passwordlessEnabled: enabled },
          update: { passwordlessEnabled: enabled },
        }),
      ],
    );

    await this.security.record({
      type: enabled ? "MFA_PASSWORDLESS_ENABLED" : "MFA_PASSWORDLESS_DISABLED",
      userId,
    });
  }

  async createMfaChallenge(
    userId: string,
    mfaLoginChallengeId: string,
  ): Promise<WebauthnMfaOptionsResultDto> {
    const { webauthnChallengeId, options } = await this.createLoginChallenge(
      userId,
      mfaLoginChallengeId,
    );
    return { webauthnChallengeId, options };
  }

  /**
   * Options for a passwordless login. An identifier that isn't eligible
   * (unknown, passwordless off, or no key left) gets decoy options of the
   * same shape — a real stored challenge, bound to no account, listing
   * stable credential ids derived from the identifier — so the response
   * never tells which accounts sign in without a password, nor lists their
   * keys. A decoy challenge then fails verification like a wrong key would.
   */
  async passwordlessOptions(
    identifier: string,
  ): Promise<WebauthnLoginOptionsResultDto> {
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
      select: { id: true, mfa: { select: { passwordlessEnabled: true } } },
    });

    if (
      user?.mfa?.passwordlessEnabled &&
      (await this.hasCredentials(user.id))
    ) {
      return this.createLoginChallenge(user.id, null);
    }

    return this.createLoginChallenge(
      null,
      null,
      decoyCredentials(
        identifier,
        this.configService.get<string>("JWT_REFRESH_SECRET") ?? "",
      ),
    );
  }

  private async createLoginChallenge(
    userId: string | null,
    mfaLoginChallengeId: string | null,
    decoys?: { credentialId: string; transports: string[] }[],
  ): Promise<{
    webauthnChallengeId: string;
    options: Awaited<ReturnType<typeof generateAuthenticationOptions>>;
  }> {
    const credentials =
      decoys ??
      (userId
        ? await this.prisma.webauthnCredential.findMany({
            where: { userId },
            select: { credentialId: true, transports: true },
          })
        : []);

    const options = await generateAuthenticationOptions({
      rpID: this.rpID(),
      userVerification: "preferred",
      allowCredentials: credentials.map((c) => ({
        id: c.credentialId,
        transports: c.transports as AuthenticatorTransportHint[],
      })),
    });

    const challenge = await this.prisma.webauthnChallenge.create({
      data: {
        userId,
        mfaLoginChallengeId,
        challenge: options.challenge,
        expiresAt: new Date(Date.now() + CHALLENGE_TTL_MINUTES * 60_000),
      },
    });

    return { webauthnChallengeId: challenge.id, options };
  }

  /** Shared verification for both the MFA-step and passwordless login flows — identical crypto either way, they only differ in what happens after (see AuthService). */
  async verifyLoginAssertion(
    webauthnChallengeId: string,
    response: AuthenticationResponseJSON,
  ): Promise<VerifiedWebauthnLogin> {
    const challenge = await this.prisma.webauthnChallenge.findUnique({
      where: { id: webauthnChallengeId },
      include: { user: true },
    });

    if (!challenge || challenge.expiresAt < new Date()) {
      if (challenge) {
        await this.prisma.webauthnChallenge.delete({
          where: { id: challenge.id },
        });
      }

      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthWebauthnChallengeExpired,
      );
    }

    const credential = await this.prisma.webauthnCredential.findUnique({
      where: { credentialId: response.id },
    });

    // A decoy challenge (no user) lands here too, like a wrong key.
    const { user } = challenge;

    if (!credential || !user || credential.userId !== user.id) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthWebauthnVerificationFailed,
      );
    }

    let verification;

    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin: this.expectedOrigins(),
        expectedRPID: this.rpID(),
        credential: toWebAuthnCredential(credential),
      });
    } catch (error) {
      this.logger.warn(`Passkey sign-in rejected: ${String(error)}`);
      verification = { verified: false } as const;
    }

    await this.prisma.webauthnChallenge.delete({ where: { id: challenge.id } });

    if (!verification.verified) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthWebauthnVerificationFailed,
      );
    }

    await this.prisma.webauthnCredential.update({
      where: { id: credential.id },
      data: {
        counter: BigInt(verification.authenticationInfo.newCounter),
        lastUsedAt: new Date(),
      },
    });

    return {
      user,
      mfaLoginChallengeId: challenge.mfaLoginChallengeId,
    };
  }

  /** An assertion challenge for a signed-in user confirming it's them. */
  async reauthOptions(userId: string): Promise<WebauthnLoginOptionsResultDto> {
    return this.createLoginChallenge(userId, null);
  }

  /** Checks a confirmation's assertion came from one of this user's keys. */
  async verifyReauth(
    userId: string,
    webauthnChallengeId: string,
    response: AuthenticationResponseJSON,
  ): Promise<void> {
    const challenge = await this.prisma.webauthnChallenge.findUnique({
      where: { id: webauthnChallengeId },
      select: { userId: true },
    });

    if (challenge?.userId !== userId) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AuthWebauthnVerificationFailed,
      );
    }

    await this.verifyLoginAssertion(webauthnChallengeId, response);
  }
}

// Narrow string[] (Prisma) down to the literal union simplewebauthn expects —
// values only ever come from what the browser itself reported at registration.
type AuthenticatorTransportHint =
  "ble" | "cable" | "hybrid" | "internal" | "nfc" | "smart-card" | "usb";

function toWebAuthnCredential(row: WebauthnCredential) {
  return {
    id: row.credentialId,
    publicKey: new Uint8Array(row.publicKey),
    counter: Number(row.counter),
    transports: row.transports as AuthenticatorTransportHint[],
  };
}

function toCredentialDto(
  row: WebauthnCredential,
): WebauthnCredentialResponseDto {
  return {
    id: row.id,
    name: row.name,
    deviceType: row.deviceType,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  };
}
