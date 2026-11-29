import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  OTP_CODE_LENGTH,
  RECOVERY_CODE_LENGTH,
} from "@loomkeep/shared/contracts";
import { HttpStatus, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EventEmitter2 } from "@nestjs/event-emitter";
import * as bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { Secret, TOTP } from "otpauth";
import { AppException } from "../common/app.exception";

import { EventsGateway } from "../events/events.gateway";
import { MailService } from "../mail/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import { SecurityEventService } from "../security/security-event.service";
import { TotpEnabledEvent } from "./auth.events";
import { BCRYPT_ROUNDS } from "./auth.service";
import { decryptTotpSecret, encryptTotpSecret } from "./mfa-crypto.util";
import { SessionCacheService } from "./session-cache.service";
import { otherSessions, revokeSessionsWith } from "./session-revocation.util";

export const RECOVERY_CODE_COUNT = 10;
// Excludes ambiguous characters (0/O, 1/I/L) so codes are easy to read/type back.
const RECOVERY_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/** Shape of a normalized recovery code — lets verifyRecoveryCode() bail before any bcrypt.compare() on input that plainly isn't one. */
const RECOVERY_CODE_PATTERN = new RegExp(
  `^[${RECOVERY_CODE_ALPHABET}]{${RECOVERY_CODE_LENGTH}}$`,
);
const TOTP_ISSUER = "Loomkeep";

@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly mail: MailService,
    private readonly eventBus: EventEmitter2,
    private readonly security: SecurityEventService,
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

  private getEncryptionKey(): Buffer {
    const key = Buffer.from(
      this.configService.getOrThrow<string>("MFA_ENCRYPTION_KEY"),
      "base64",
    );

    if (key.length !== 32) {
      throw new Error("MFA_ENCRYPTION_KEY must decode to exactly 32 bytes");
    }

    return key;
  }

  /**
   * Generates a fresh TOTP secret and persists it encrypted right away, with
   * `totpEnabled` left false until `confirmTotp` validates a live code —
   * so a user who closes the setup modal without confirming just leaves an
   * inert secret that the next setup attempt overwrites. Refused while TOTP
   * is on: the secret it would overwrite is then the active one.
   */
  async generateTotpSetup(
    userId: string,
    email: string,
  ): Promise<{ otpauthUri: string; secret: string }> {
    const secret = new Secret({ size: 20 });
    const totp = new TOTP({
      issuer: TOTP_ISSUER,
      label: email,
      algorithm: "SHA1",
      digits: OTP_CODE_LENGTH,
      period: 30,
      secret,
    });

    // Every account gets its row at registration; this only covers one
    // created otherwise, so the conditional write below has a row to match.
    await this.prisma.userMfa.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    // One conditional write, so a confirmation landing in between can't
    // have its fresh secret replaced either.
    const { count } = await this.prisma.userMfa.updateMany({
      where: { userId, totpEnabled: false },
      data: {
        totpSecretEnc: encryptTotpSecret(
          secret.base32,
          this.getEncryptionKey(),
        ),
      },
    });

    if (count === 0) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.AuthMfaTotpAlreadyEnabled,
      );
    }

    return { otpauthUri: totp.toString(), secret: secret.base32 };
  }

  async confirmTotp(
    userId: string,
    code: string,
    currentSessionId?: string,
    userAgent?: string,
  ): Promise<{ recoveryCodes?: string[] }> {
    const mfa = await this.prisma.userMfa.findUnique({
      where: { userId },
      select: { totpSecretEnc: true },
    });

    if (!mfa?.totpSecretEnc) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthMfaTotpNotInProgress,
      );
    }

    if (!this.validateTotpCode(mfa.totpSecretEnc, code)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.AuthMfaInvalidCode,
      );
    }

    await revokeSessionsWith(
      this.sessionDeps,
      otherSessions(userId, currentSessionId),
      [
        this.prisma.userMfa.update({
          where: { userId },
          data: { totpEnabled: true },
        }),
      ],
    );

    const recoveryCodes = await this.ensureRecoveryCodes(userId);
    await this.eventBus.emitAsync(
      TotpEnabledEvent.NAME,
      new TotpEnabledEvent(userId),
    );
    await this.security.record({
      type: "MFA_TOTP_ENABLED",
      userId,
      userAgent,
    });
    return { recoveryCodes };
  }

  async disableTotp(
    userId: string,
    currentSessionId?: string,
    userAgent?: string,
  ): Promise<void> {
    await revokeSessionsWith(
      this.sessionDeps,
      otherSessions(userId, currentSessionId),
      [
        this.prisma.userMfa.update({
          where: { userId },
          data: {
            totpEnabled: false,
            totpSecretEnc: null,
            totpLastStep: null,
          },
        }),
      ],
    );
    await this.security.record({
      type: "MFA_TOTP_DISABLED",
      userId,
      userAgent,
    });
  }

  async setEmailMfaEnabled(
    userId: string,
    enabled: boolean,
    currentSessionId?: string,
    userAgent?: string,
  ): Promise<{ recoveryCodes?: string[] }> {
    await revokeSessionsWith(
      this.sessionDeps,
      otherSessions(userId, currentSessionId),
      [
        this.prisma.userMfa.upsert({
          where: { userId },
          create: { userId, emailEnabled: enabled },
          update: { emailEnabled: enabled },
        }),
      ],
    );

    const recoveryCodes = enabled
      ? await this.ensureRecoveryCodes(userId)
      : undefined;
    await this.security.record({
      type: enabled ? "MFA_EMAIL_ENABLED" : "MFA_EMAIL_DISABLED",
      userId,
      userAgent,
    });
    return { recoveryCodes };
  }

  async getMfaStatus(userId: string): Promise<{
    totpEnabled: boolean;
    emailEnabled: boolean;
    recoveryCodesRemaining: number;
  }> {
    const [mfa, recoveryCodesRemaining] = await Promise.all([
      this.prisma.userMfa.findUnique({
        where: { userId },
        select: { totpEnabled: true, emailEnabled: true },
      }),
      this.prisma.mfaRecoveryCode.count({ where: { userId } }),
    ]);
    return {
      totpEnabled: mfa?.totpEnabled ?? false,
      emailEnabled: mfa?.emailEnabled ?? false,
      recoveryCodesRemaining,
    };
  }

  /** Generates a fresh batch of 10, deleting any existing ones first. */
  async regenerateRecoveryCodes(
    userId: string,
    currentSessionId?: string,
    userAgent?: string,
  ): Promise<string[]> {
    const codes = await this.generateRecoveryCodes(userId, {
      deleteExisting: true,
      revokeSessions: true,
      currentSessionId,
    });
    await this.security.record({
      type: "MFA_RECOVERY_CODES_REGENERATED",
      userId,
      userAgent,
    });
    return codes;
  }

  /**
   * Only generates if the user has none yet — called when a first MFA
   * method is enabled. Public: also called from WebauthnService, since
   * registering the first passkey is just as much a "first MFA method"
   * moment as confirming TOTP or turning on email MFA.
   */
  async ensureRecoveryCodes(userId: string): Promise<string[] | undefined> {
    const existing = await this.prisma.mfaRecoveryCode.count({
      where: { userId },
    });
    if (existing > 0) return undefined;
    return this.generateRecoveryCodes(userId, {
      deleteExisting: false,
      revokeSessions: false,
      currentSessionId: undefined,
    });
  }

  private async generateRecoveryCodes(
    userId: string,
    {
      deleteExisting,
      revokeSessions,
      currentSessionId,
    }: {
      deleteExisting: boolean;
      revokeSessions: boolean;
      currentSessionId?: string;
    },
  ): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
      generateRecoveryCode(),
    );
    const hashed = await Promise.all(
      codes.map((code) => bcrypt.hash(code, BCRYPT_ROUNDS)),
    );

    const writes = [
      ...(deleteExisting
        ? [this.prisma.mfaRecoveryCode.deleteMany({ where: { userId } })]
        : []),
      ...hashed.map((codeHash) =>
        this.prisma.mfaRecoveryCode.create({ data: { userId, codeHash } }),
      ),
    ];

    if (revokeSessions) {
      await revokeSessionsWith(
        this.sessionDeps,
        otherSessions(userId, currentSessionId),
        writes,
      );
    } else {
      await this.prisma.$transaction(writes);
    }

    return codes;
  }

  /** Normalizes (strips separators, uppercases), matches, and deletes the consumed row. */
  async verifyRecoveryCode(userId: string, rawCode: string): Promise<boolean> {
    const normalized = rawCode.replace(/[\s-]/g, "").toUpperCase();

    // A 6-digit TOTP/email code can never be a 10-character recovery code —
    // bailing here avoids up to RECOVERY_CODE_COUNT bcrypt.compare() calls
    // (12 rounds each) per rejected login attempt, which verifyMfaLogin()'s
    // `||` chain otherwise falls through to on every wrong TOTP/email guess.
    if (!RECOVERY_CODE_PATTERN.test(normalized)) return false;

    const rows = await this.prisma.mfaRecoveryCode.findMany({
      where: { userId },
    });

    for (const row of rows) {
      if (await bcrypt.compare(normalized, row.codeHash)) {
        await this.prisma.mfaRecoveryCode.delete({ where: { id: row.id } });
        return true;
      }
    }

    return false;
  }

  /** Decrypts the stored secret and validates a live 6-digit TOTP code, +-1 step of drift. */
  validateTotpCode(totpSecretEnc: string, code: string): boolean {
    return this.totpStep(totpSecretEnc, code) !== null;
  }

  /**
   * A live code, accepted once: the step it was generated for, or an earlier
   * one, can't serve again — whether it served at sign-in or at a confirmation.
   */
  async acceptTotpCode(
    userId: string,
    totpSecretEnc: string,
    code: string,
  ): Promise<"accepted" | "invalid" | "reused"> {
    const step = this.totpStep(totpSecretEnc, code);
    if (step === null) return "invalid";

    const { count } = await this.prisma.userMfa.updateMany({
      where: {
        userId,
        OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }],
      },
      data: { totpLastStep: step },
    });
    return count === 1 ? "accepted" : "reused";
  }

  /** The 30-second step a live code was generated for, or null. */
  private totpStep(totpSecretEnc: string, code: string): number | null {
    if (!/^\d{6}$/.test(code)) return null;
    const secret = decryptTotpSecret(totpSecretEnc, this.getEncryptionKey());
    const totp = new TOTP({
      issuer: TOTP_ISSUER,
      algorithm: "SHA1",
      digits: OTP_CODE_LENGTH,
      period: 30,
      secret: Secret.fromBase32(secret),
    });
    const delta = totp.validate({ token: code, window: 1 });
    return delta === null ? null : totp.counter() + delta;
  }
}

function generateRecoveryCode(): string {
  let code = "";

  for (let i = 0; i < RECOVERY_CODE_LENGTH; i++) {
    code += RECOVERY_CODE_ALPHABET[randomInt(0, RECOVERY_CODE_ALPHABET.length)];
  }

  return code;
}
