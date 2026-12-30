import { ErrorCode } from "@loomkeep/shared/catalog";
import { RealtimeEvent } from "@loomkeep/shared/contracts";
import { HttpStatus } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import type { EventEmitter2 } from "@nestjs/event-emitter";
import type { JwtService } from "@nestjs/jwt";
import { Prisma, type User } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { vi, type Mock } from "vitest";
import type { ApiKeysService } from "../api-keys/api-keys.service";
import { AppException } from "../common/app.exception";
import type { HibpService } from "../common/hibp.service";
import type { EventsGateway } from "../events/events.gateway";
import type { MailService } from "../mail/mail.service";
import type { AdminAlertService } from "../notifications/admin-alert.service";
import { notificationCopy } from "../notifications/notification-copy";
import type { NotificationService } from "../notifications/notification.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { SecurityEventService } from "../security/security-event.service";
import { PersonalInvitationAcceptedEvent } from "./auth.events";
import type { AuthResult } from "./auth.service";
import { AuthService } from "./auth.service";
import type { InvitationService } from "./invitation.service";
import type { MfaService } from "./mfa.service";
import { SessionCacheService } from "./session-cache.service";
import type { TurnstileService } from "./turnstile.service";
import type { WebauthnService } from "./webauthn.service";

/** Login tests here all use non-MFA accounts, so the result is always the AuthResult branch. */
function asAuthResult(
  result: Awaited<ReturnType<AuthService["login"]>>,
): AuthResult {
  if (result.mfaRequired) {
    throw new Error("Expected a completed login, got an MFA challenge");
  }

  return result;
}

const SECRETS: Record<string, string> = {
  JWT_ACCESS_SECRET: "access-secret",
  JWT_REFRESH_SECRET: "refresh-secret",
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The UserMfa row's columns, set flat for brevity. */
type MfaOverrides = {
  mfaTotpEnabled?: boolean;
  mfaTotpSecretEnc?: string | null;
  mfaEmailEnabled?: boolean;
};

function makeUser(overrides: Partial<User> & MfaOverrides = {}): User {
  const {
    mfaTotpEnabled = false,
    mfaTotpSecretEnc = null,
    mfaEmailEnabled = false,
    ...rest
  } = overrides;
  return {
    id: "user-1",
    email: "alice@example.com",
    username: "alice",
    displayName: "Alice",
    passwordHash: "irrelevant",
    birthDate: null,
    allowAdultContent: false,
    notifyEmail: true,
    notifyPush: true,
    role: "USER",
    mfa: {
      totpEnabled: mfaTotpEnabled,
      totpSecretEnc: mfaTotpSecretEnc,
      totpLastStep: null,
      emailEnabled: mfaEmailEnabled,
      passwordlessEnabled: false,
    },
    locale: "fr",
    enabledDomains: ["MOVIE", "SERIES", "ANIME", "GAME", "BOOK"],
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...rest,
  } as User;
}

function makeService(
  adminEmail?: string,
  registrationEnabled?: string,
  env: Record<string, string> = {},
) {
  const instanceEnv: Record<string, string> = {
    WEB_ORIGIN: "https://loomkeep.app",
    ...env,
  };
  const prisma = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      // The consent and onboarding rows toUserDto reads.
      findUniqueOrThrow: vi
        .fn()
        .mockResolvedValue({ consent: null, onboarding: null }),
      create: vi.fn(),
      update: vi.fn(),
    },
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn(),
    },
    consumedRefreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
    },
    userDevice: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      update: vi.fn(),
    },
    securityEvent: {
      // The account-wide MFA lock reads the recent MFA_CHALLENGE_LOCKED trail.
      findMany: vi.fn().mockResolvedValue([]),
    },
    mfaLoginChallenge: {
      create: vi.fn(),
      findUnique: vi.fn(),
      // The attempt verifyMfaLogin consumes before checking a code.
      update: vi.fn().mockResolvedValue({ attempts: 1 }),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    userToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn((operation: unknown) =>
      typeof operation === "function"
        ? operation(prisma)
        : Promise.all(operation as Promise<unknown>[]),
    ),
  } as unknown as PrismaService;

  const jwtService = {
    signAsync: vi
      .fn()
      .mockImplementation(async (payload: Record<string, unknown>) =>
        payload.jti ? `refresh-${payload.jti}` : `access-${payload.sub}`,
      ),
    verifyAsync: vi.fn().mockResolvedValue({}),
  } as unknown as JwtService;

  const configService = {
    getOrThrow: vi.fn((key: string) => SECRETS[key]),
    get: vi.fn((key: string) => {
      if (key === "ADMIN_EMAIL") return adminEmail;
      if (key === "REGISTRATION_ENABLED") return registrationEnabled ?? "true";
      return instanceEnv[key];
    }),
  } as unknown as ConfigService;

  const mail = {
    send: vi.fn().mockResolvedValue(true),
    sendRequired: vi.fn(),
    isConfigured: vi.fn().mockReturnValue(false),
  } as unknown as MailService;

  const security = {
    record: vi.fn().mockResolvedValue(new Date("2026-10-03T10:15:00Z")),
  } as unknown as SecurityEventService;

  const turnstile = {
    verify: vi.fn().mockResolvedValue(true),
  } as unknown as TurnstileService;

  const hibp = {
    isPasswordPwned: vi.fn().mockResolvedValue(false),
  } as unknown as HibpService;

  const mfa = {
    acceptTotpCode: vi.fn(),
    verifyRecoveryCode: vi.fn().mockResolvedValue(false),
  } as unknown as MfaService;

  const webauthn = {
    hasCredentials: vi.fn().mockResolvedValue(false),
  } as unknown as WebauthnService;

  const sessionCache = new SessionCacheService();
  const events = {
    disconnectSession: vi.fn(),
    emitToUser: vi.fn(),
  } as unknown as EventsGateway;
  const invitations = {
    findRedeemableFor: vi.fn(),
    claim: vi.fn(),
  } as unknown as InvitationService;
  const eventBus = {
    emitAsync: vi.fn().mockResolvedValue([]),
  } as unknown as EventEmitter2;

  const apiKeys = {
    reviewAfterPasswordChange: vi.fn().mockResolvedValue(0),
  } as unknown as ApiKeysService;

  const notifications = {
    create: vi.fn(),
    copyFor: vi.fn(async () => notificationCopy("en")),
  } as unknown as NotificationService;
  const adminAlerts = {
    notify: vi.fn().mockResolvedValue(0),
  } as unknown as AdminAlertService;

  const service = new AuthService(
    prisma,
    jwtService,
    configService,
    mail,
    security,
    turnstile,
    hibp,
    mfa,
    webauthn,
    sessionCache,
    events,
    invitations,
    eventBus,
    apiKeys,
    notifications,
    adminAlerts,
  );

  return {
    service,
    prisma,
    jwtService,
    configService,
    mail,
    security,
    turnstile,
    hibp,
    mfa,
    webauthn,
    sessionCache,
    events,
    invitations,
    eventBus,
    notifications,
    adminAlerts,
  };
}

/** The templates `mail` was asked to send, in order. */
function sentTemplates(mail: MailService): string[] {
  return [mail.send as Mock, mail.sendRequired as Mock].flatMap((send) =>
    send.mock.calls.map(([template]) => template as string),
  );
}

describe("AuthService.register with an invitation", () => {
  const dto = {
    email: "bob@example.com",
    password: "secret1234",
    displayName: "Bob",
    acceptedTerms: true,
    certifiedAge: true,
    inviteToken: "raw-invite",
  };

  function withFreshAccount(prisma: PrismaService) {
    (prisma.user.findUnique as Mock)
      .mockResolvedValueOnce(null) // email uniqueness
      .mockResolvedValueOnce(null); // username uniqueness
    (prisma.user.create as Mock).mockImplementation(
      async ({ data }: { data: Partial<User> }) => makeUser(data),
    );
  }

  it("lets the sign-up through while registration is closed", async () => {
    const { service, prisma, invitations } = makeService(undefined, "false");
    (invitations.findRedeemableFor as Mock).mockResolvedValue({
      id: "inv-1",
      email: null,
    });
    withFreshAccount(prisma);

    await service.register(dto);

    expect(invitations.findRedeemableFor).toHaveBeenCalledWith(
      "raw-invite",
      "bob@example.com",
    );
    expect(invitations.claim).toHaveBeenCalledWith(prisma, "inv-1");
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        invitationId: "inv-1",
        emailVerified: false,
      }),
    });
  });

  it("marks the email verified and skips the verification mail for an address-bound invitation", async () => {
    const { service, prisma, invitations, mail } = makeService();
    (invitations.findRedeemableFor as Mock).mockResolvedValue({
      id: "inv-1",
      email: "bob@example.com",
    });
    withFreshAccount(prisma);

    await service.register(dto);

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ emailVerified: true }),
    });
    expect(prisma.userToken.create).not.toHaveBeenCalled();
    expect(sentTemplates(mail)).not.toContain("verifyEmail");
    expect(sentTemplates(mail)).toContain("welcome");
  });

  it("tells the inviter and the administrators that someone joined", async () => {
    const { service, prisma, invitations, notifications, adminAlerts } =
      makeService();
    (invitations.findRedeemableFor as Mock).mockResolvedValue({
      id: "inv-1",
      email: null,
      createdById: "alice",
    });
    withFreshAccount(prisma);

    await service.register(dto);

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "alice",
        type: "INVITATION_ACCEPTED",
        title: "Bob",
        body: "joined Loomkeep through your invitation",
      }),
    );
    expect(adminAlerts.notify).toHaveBeenCalledWith(
      "ADMIN_NEW_USER",
      expect.anything(),
    );
  });

  it("announces a sign-up through a personal link, for the follow social adds", async () => {
    const { service, prisma, invitations, eventBus } = makeService();
    (invitations.findRedeemableFor as Mock).mockResolvedValue({
      id: "inv-1",
      email: null,
      createdById: "alice",
      personal: true,
    });
    withFreshAccount(prisma);

    const { user } = await service.register(dto);

    expect(eventBus.emitAsync).toHaveBeenCalledWith(
      PersonalInvitationAcceptedEvent.NAME,
      new PersonalInvitationAcceptedEvent("alice", user.id),
    );
  });

  it("announces nothing for an admin invitation", async () => {
    const { service, prisma, invitations, eventBus } = makeService();
    (invitations.findRedeemableFor as Mock).mockResolvedValue({
      id: "inv-1",
      email: null,
      createdById: "admin-1",
      personal: false,
    });
    withFreshAccount(prisma);

    await service.register(dto);

    expect(eventBus.emitAsync).not.toHaveBeenCalled();
  });

  it("creates no account when the invitation can't be redeemed", async () => {
    const { service, prisma, invitations } = makeService(undefined, "false");
    (invitations.findRedeemableFor as Mock).mockRejectedValue(
      new AppException(400, ErrorCode.AuthInvalidInvitation),
    );

    await expect(service.register(dto)).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidInvitation,
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("rolls the account back when the last place was taken meanwhile", async () => {
    const { service, prisma, invitations } = makeService();
    (invitations.findRedeemableFor as Mock).mockResolvedValue({
      id: "inv-1",
      email: null,
    });
    (invitations.claim as Mock).mockRejectedValue(
      new AppException(400, ErrorCode.AuthInvalidInvitation),
    );
    withFreshAccount(prisma);

    await expect(service.register(dto)).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidInvitation,
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });
});

describe("AuthService.register", () => {
  describe("on an instance closed to sign-ups", () => {
    const attempt = (email: string) => ({
      email,
      password: "secret1234",
      displayName: "Alice",
      acceptedTerms: true,
      certifiedAge: true,
    });

    it("takes the first account", async () => {
      const { service, prisma } = makeService(undefined, "false");
      (prisma.user.findFirst as Mock).mockResolvedValue(null);
      (prisma.user.findUnique as Mock).mockResolvedValue(null);
      (prisma.user.create as Mock).mockResolvedValue(
        makeUser({ email: "alice@example.com" }),
      );

      await expect(
        service.register(attempt("alice@example.com")),
      ).resolves.toMatchObject({ user: { email: "alice@example.com" } });
    });

    it("refuses anyone once an account exists", async () => {
      const { service, prisma } = makeService(undefined, "false");
      (prisma.user.findFirst as Mock).mockResolvedValue({ id: "user-1" });

      await expect(
        service.register(attempt("bob@example.com")),
      ).rejects.toMatchObject({ code: ErrorCode.AuthRegistrationDisabled });
    });

    it("keeps the first account for ADMIN_EMAIL when it is set", async () => {
      const { service, prisma } = makeService("owner@example.com", "false");
      (prisma.user.findFirst as Mock).mockResolvedValue(null);

      await expect(
        service.register(attempt("stranger@example.com")),
      ).rejects.toMatchObject({ code: ErrorCode.AuthRegistrationDisabled });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  it("throws AppException(auth.registration_disabled) when registration is disabled", async () => {
    const { service, prisma, turnstile } = makeService(undefined, "false");

    await expect(
      service.register({
        email: "alice@example.com",
        password: "secret1234",
        displayName: "Alice",
        acceptedTerms: true,
        certifiedAge: true,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AuthRegistrationDisabled });
    expect(turnstile.verify).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("throws AppException(auth.anti_bot_verification_failed) when Turnstile verification fails", async () => {
    const { service, prisma, turnstile } = makeService();
    (turnstile.verify as Mock).mockResolvedValue(false);

    await expect(
      service.register({
        email: "alice@example.com",
        password: "secret1234",
        displayName: "Alice",
        acceptedTerms: true,
        certifiedAge: true,
        turnstileToken: "bad-token",
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.AuthAntiBotVerificationFailed,
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("throws AppException(auth.email_already_exists) when the email is already taken", async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue(makeUser());

    await expect(
      service.register({
        email: "alice@example.com",
        password: "secret1234",
        displayName: "Alice",
        acceptedTerms: true,
        certifiedAge: true,
      }),
    ).rejects.toMatchObject({
      code: ErrorCode.AuthEmailAlreadyExists,
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("throws AppException(auth.password_breached) when the password has appeared in a data breach", async () => {
    const { service, prisma, hibp } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue(null);
    (hibp.isPasswordPwned as Mock).mockResolvedValue(true);

    await expect(
      service.register({
        email: "alice@example.com",
        password: "secret1234",
        displayName: "Alice",
        acceptedTerms: true,
        certifiedAge: true,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AuthPasswordBreached });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("throws AppException(auth.email_already_exists) when create() races a concurrent registration for the same email", async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as Mock)
      .mockResolvedValueOnce(null) // email uniqueness check passes...
      .mockResolvedValueOnce(null); // ...as does the username check
    (prisma.user.create as Mock).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
        meta: { target: ["email"] },
      }),
    );

    // ...but a second registration for the same email won the race and
    // create()'s unique constraint fires instead of the findUnique() check.
    await expect(
      service.register({
        email: "alice@example.com",
        password: "secret1234",
        displayName: "Alice",
        acceptedTerms: true,
        certifiedAge: true,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AuthEmailAlreadyExists });
  });

  it("propagates a P2002 on a username collision instead of misreporting it as an email conflict", async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    (prisma.user.create as Mock).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
        meta: { target: ["username"] },
      }),
    );

    await expect(
      service.register({
        email: "alice@example.com",
        password: "secret1234",
        displayName: "Alice",
        acceptedTerms: true,
        certifiedAge: true,
      }),
    ).rejects.not.toMatchObject({ code: ErrorCode.AuthEmailAlreadyExists });
  });

  it("creates the user with a bcrypt hash, opens a session and sends welcome/verify emails", async () => {
    const { service, prisma, mail, security } = makeService();
    (prisma.user.findUnique as Mock)
      .mockResolvedValueOnce(null) // email uniqueness check
      .mockResolvedValueOnce(null); // username uniqueness check
    (prisma.user.create as Mock).mockImplementation(
      async ({ data }: { data: Partial<User> }) => makeUser(data),
    );

    const result = await service.register({
      email: "alice@example.com",
      password: "secret1234",
      displayName: "Alice",
      acceptedTerms: true,
      certifiedAge: true,
    });

    const createArgs = (prisma.user.create as Mock).mock.calls[0][0];
    expect(createArgs.data.email).toBe("alice@example.com");
    expect(
      await bcrypt.compare("secret1234", createArgs.data.passwordHash),
    ).toBe(true);
    expect(createArgs.data.username).toBe("alice");
    const consent = createArgs.data.consent.create;
    expect(consent.acceptedTermsAt).toBeInstanceOf(Date);
    expect(consent.acceptedTermsVersion).toBeTruthy();
    expect(consent.certifiedAgeAt).toBeInstanceOf(Date);

    expect(result.user.email).toBe("alice@example.com");
    expect(result.tokens.accessToken).toBeTruthy();
    expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
    expect(prisma.userToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: "EMAIL_VERIFICATION" }),
      }),
    );
    expect(mail.send).toHaveBeenCalledWith(
      "welcome",
      { email: "alice@example.com", locale: "en" },
      "Alice",
    );
    expect(mail.send).toHaveBeenCalledWith(
      "verifyEmail",
      { email: "alice@example.com", locale: "en" },
      expect.any(String),
    );
    expect(security.record).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "USER_REGISTERED",
      }),
    );
  });

  it("uses the explicit page locale instead of the header fallback", async () => {
    const { service, prisma, mail } = makeService();
    (prisma.user.findUnique as Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    (prisma.user.create as Mock).mockImplementation(
      async ({ data }: { data: Partial<User> }) => makeUser(data),
    );

    await service.register(
      {
        email: "alice@example.com",
        password: "secret1234",
        displayName: "Alice",
        acceptedTerms: true,
        certifiedAge: true,
        locale: "en",
      },
      undefined,
      undefined,
      "fr",
    );

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ locale: "en" }),
      }),
    );
    expect(mail.send).toHaveBeenCalledWith(
      "welcome",
      expect.objectContaining({ email: "alice@example.com", locale: "en" }),
      "Alice",
    );
  });

  it("falls back to Accept-Language for clients that do not send a locale", async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    (prisma.user.create as Mock).mockImplementation(
      async ({ data }: { data: Partial<User> }) => makeUser(data),
    );

    await service.register(
      {
        email: "alice@example.com",
        password: "secret1234",
        displayName: "Alice",
        acceptedTerms: true,
        certifiedAge: true,
      },
      undefined,
      undefined,
      "fr-FR,fr;q=0.9,en;q=0.8",
    );

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ locale: "fr" }),
      }),
    );
  });

  it("appends a random suffix when the slugified username is taken", async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as Mock)
      .mockResolvedValueOnce(null) // email uniqueness
      .mockResolvedValueOnce(makeUser()) // "alice" taken
      .mockResolvedValueOnce(null); // suffixed candidate free
    (prisma.user.create as Mock).mockImplementation(
      async ({ data }: { data: Partial<User> }) => makeUser(data),
    );

    await service.register({
      email: "alice@example.com",
      password: "secret1234",
      displayName: "Alice",
      acceptedTerms: true,
      certifiedAge: true,
    });

    const createArgs = (prisma.user.create as Mock).mock.calls[0][0];
    expect(createArgs.data.username).toMatch(/^alice.+/);
  });
});

describe("AuthService.login", () => {
  it("throws AppException(auth.invalid_credentials) when no user matches the identifier", async () => {
    const { service, prisma } = makeService();
    (prisma.user.findFirst as Mock).mockResolvedValue(null);

    await expect(
      service.login({ identifier: "nobody", password: "whatever" }),
    ).rejects.toMatchObject({ code: ErrorCode.AuthInvalidCredentials });
  });

  it("throws AppException(auth.invalid_credentials) when the password doesn't match", async () => {
    const { service, prisma, security } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);

    await expect(
      service.login({ identifier: "alice@example.com", password: "wrong" }),
    ).rejects.toMatchObject({ code: ErrorCode.AuthInvalidCredentials });
    expect(security.record).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "LOGIN_FAILED",
        userId: user.id,
        identifier: "alice@example.com",
      }),
    );
  });

  it("returns tokens and records a session on success", async () => {
    const { service, prisma, jwtService } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);

    const result = asAuthResult(
      await service.login({
        identifier: "alice@example.com",
        password: "correct-password",
      }),
    );

    expect(result.user.id).toBe(user.id);
    expect(result.tokens.accessToken).toBeTruthy();
    expect(result.tokens.refreshToken).toBeTruthy();
    expect(jwtService.signAsync).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      expect.objectContaining({ expiresIn: 900 }),
    );
    expect(jwtService.signAsync).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({ expiresIn: 2592000 }),
    );
    expect(prisma.refreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: user.id }),
      }),
    );
  });

  it("bumps lastActiveAt and clears any pending inactivity warning", async () => {
    const { service, prisma } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);

    await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: { lastActiveAt: expect.any(Date), inactivityWarningSentAt: null },
    });
  });

  it("keeps the sessions of other machines sending the same User-Agent", async () => {
    const { service, prisma } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);

    await service.login(
      { identifier: "alice@example.com", password: "correct-password" },
      "some-user-agent",
    );

    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it("alerts by email and logs a security event when the device has never been seen", async () => {
    const { service, prisma, mail, security } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.userDevice.findUnique as Mock).mockResolvedValue(null);

    await service.login(
      { identifier: "alice@example.com", password: "correct-password" },
      "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36",
      "203.0.113.42",
    );

    expect(prisma.userDevice.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: user.id,
          deviceKey: "Chrome · Windows",
        }),
      }),
    );
    expect(mail.send).toHaveBeenCalledWith(
      "newDeviceLogin",
      { email: user.email, locale: user.locale },
      "Chrome · Windows",
      "203.0.113.42",
      new Date("2026-10-03T10:15:00Z"),
    );
    expect(security.record).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "NEW_DEVICE_LOGIN",
        userId: user.id,
      }),
    );
  });

  it("does not alert when logging in again from an already-known device", async () => {
    const { service, prisma, mail, security } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.userDevice.findUnique as Mock).mockResolvedValue({
      id: "device-1",
      userId: user.id,
      deviceKey: "Chrome · Windows",
      userAgent: "some-old-ua",
    });

    await service.login(
      { identifier: "alice@example.com", password: "correct-password" },
      "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36",
    );

    expect(prisma.userDevice.create).not.toHaveBeenCalled();
    expect(prisma.userDevice.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "device-1" } }),
    );
    expect(sentTemplates(mail)).not.toContain("newDeviceLogin");
    expect(security.record).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "NEW_DEVICE_LOGIN" }),
    );
  });

  it("still signs in when a concurrent login from the same browser recorded the device first", async () => {
    const { service, prisma, mail } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.userDevice.findUnique as Mock).mockResolvedValue(null);
    (prisma.userDevice.create as Mock).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "test",
      }),
    );

    const result = asAuthResult(
      await service.login(
        { identifier: "alice@example.com", password: "correct-password" },
        "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36",
      ),
    );

    expect(result.tokens.accessToken).toBeDefined();
    // The request that recorded the device owns the new-device alert.
    expect(sentTemplates(mail)).not.toContain("newDeviceLogin");
  });
});

// The password was bounded by IP only: spread over many addresses, the
// guesses on one account had no limit (audit 2026-11-17, SEC-09).
describe("AuthService.login — slowed down per account", () => {
  const secondsAgo = (seconds: number) => ({
    createdAt: new Date(Date.now() - seconds * 1000),
  });
  const failures = (...ages: number[]) => ages.map(secondsAgo);

  async function aliceWith(password = "correct-password") {
    const made = makeService();
    const user = makeUser({ passwordHash: await bcrypt.hash(password, 4) });
    (made.prisma.user.findFirst as Mock).mockResolvedValue(user);
    return { ...made, user };
  }

  it("lets four failures go by without a wait", async () => {
    const { service, prisma } = await aliceWith();
    (prisma.securityEvent.findMany as Mock).mockResolvedValue(
      failures(1, 2, 3, 4),
    );

    await expect(
      service.login({ identifier: "alice", password: "correct-password" }),
    ).resolves.toMatchObject({ mfaRequired: false });
  });

  it("makes the next try wait after five, doubling with each, even with the right password", async () => {
    const { service, prisma, security } = await aliceWith();
    // Seven failures: 2^(7-5) = 4 s after the last one, 1 s ago.
    (prisma.securityEvent.findMany as Mock).mockResolvedValue(
      failures(1, 30, 60, 90, 120, 150, 180),
    );

    await expect(
      service.login({ identifier: "alice", password: "correct-password" }),
    ).rejects.toMatchObject({
      code: ErrorCode.AuthLoginSlowedDown,
      params: { retryAfterSeconds: 3 },
    });
    expect(prisma.securityEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: "LOGIN_FAILED",
          userId: "user-1",
        }),
      }),
    );
    // A refused try checks no password, so it counts as no failure.
    expect(security.record).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it("lets a try through once the wait is over", async () => {
    const { service, prisma } = await aliceWith();
    (prisma.securityEvent.findMany as Mock).mockResolvedValue(
      failures(5, 30, 60, 90, 120, 150, 180),
    );

    await expect(
      service.login({ identifier: "alice", password: "correct-password" }),
    ).resolves.toMatchObject({ mfaRequired: false });
  });

  it("never waits more than 15 minutes", async () => {
    const { service, prisma } = await aliceWith();
    (prisma.securityEvent.findMany as Mock).mockResolvedValue(
      failures(...Array.from({ length: 30 }, (_, i) => i + 1)),
    );

    await expect(
      service.login({ identifier: "alice", password: "correct-password" }),
    ).rejects.toMatchObject({ params: { retryAfterSeconds: 899 } });
  });

  // Answering differently for an unknown identifier would tell which ones
  // are accounts.
  it("slows an unknown identifier down the same way", async () => {
    const { service, prisma } = makeService();
    (prisma.user.findFirst as Mock).mockResolvedValue(null);
    (prisma.securityEvent.findMany as Mock).mockResolvedValue(
      failures(0, 2, 3, 4, 5),
    );

    await expect(
      service.login({ identifier: "nobody", password: "whatever" }),
    ).rejects.toMatchObject({ code: ErrorCode.AuthLoginSlowedDown });
    expect(prisma.securityEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: null, identifier: "nobody" }),
      }),
    );
  });
});

describe("AuthService admin bootstrap (ADMIN_EMAIL)", () => {
  it("grants the ADMIN role on login when the email matches", async () => {
    const { service, prisma } = makeService("alice@example.com");
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, role: "USER" });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.user.update as Mock).mockImplementation(
      async ({ data }: { data: Partial<User> }) =>
        makeUser({ ...user, ...data }),
    );

    const result = asAuthResult(
      await service.login({
        identifier: "alice@example.com",
        password: "correct-password",
      }),
    );

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: { role: "ADMIN" },
    });
    expect(result.user.role).toBe("ADMIN");
  });

  it("matches the email case-insensitively", async () => {
    const { service, prisma } = makeService("Alice@Example.com");
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, role: "USER" });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.user.update as Mock).mockImplementation(
      async ({ data }: { data: Partial<User> }) =>
        makeUser({ ...user, ...data }),
    );

    await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(prisma.user.update).toHaveBeenCalled();
  });

  it("is idempotent: no update when the role is already ADMIN", async () => {
    const { service, prisma } = makeService("alice@example.com");
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, role: "ADMIN" });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);

    await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(prisma.user.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ role: expect.anything() }),
      }),
    );
  });

  it("does not promote a non-matching account", async () => {
    const { service, prisma } = makeService("admin@example.com");
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, role: "USER" });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);

    const result = asAuthResult(
      await service.login({
        identifier: "alice@example.com",
        password: "correct-password",
      }),
    );

    expect(prisma.user.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ role: expect.anything() }),
      }),
    );
    expect(result.user.role).toBe("USER");
  });

  it("does not promote an unverified address when the instance can send email", async () => {
    const { service, prisma, mail } = makeService("alice@example.com");
    (mail.isConfigured as Mock).mockReturnValue(true);
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, role: "USER", emailVerified: false });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);

    const result = asAuthResult(
      await service.login({
        identifier: "alice@example.com",
        password: "correct-password",
      }),
    );

    expect(prisma.user.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ role: expect.anything() }),
      }),
    );
    expect(result.user.role).toBe("USER");
  });

  it("promotes the verified address when the instance can send email", async () => {
    const { service, prisma, mail } = makeService("alice@example.com");
    (mail.isConfigured as Mock).mockReturnValue(true);
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, role: "USER", emailVerified: true });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.user.update as Mock).mockImplementation(
      async ({ data }: { data: Partial<User> }) =>
        makeUser({ ...user, ...data }),
    );

    await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: { role: "ADMIN" },
    });
  });

  it("does nothing when ADMIN_EMAIL is unset (hosted mode)", async () => {
    const { service, prisma } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, role: "USER" });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);

    await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(prisma.user.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ role: expect.anything() }),
      }),
    );
  });
});

describe("AuthService.refresh", () => {
  it("throws AppException(auth.invalid_refresh_token) when the JWT itself fails verification", async () => {
    const { service, jwtService } = makeService();
    (jwtService.verifyAsync as Mock).mockRejectedValue(new Error("bad"));

    await expect(service.refresh("some-token")).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidRefreshToken,
    });
  });

  it("throws AppException(auth.invalid_refresh_token) when no matching session is stored", async () => {
    const { service, prisma } = makeService();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue(null);

    await expect(service.refresh("some-token")).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidRefreshToken,
    });
  });

  it("revokes the token family when a consumed refresh token is replayed", async () => {
    const { service, prisma, sessionCache, events } = makeService();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue(null);
    (prisma.consumedRefreshToken.findUnique as Mock).mockResolvedValue({
      sessionId: "rt-1",
      createdAt: new Date(Date.now() - 60_000),
    });
    sessionCache.markLive("rt-1");

    await expect(service.refresh("replayed-token")).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidRefreshToken,
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { id: "rt-1" },
    });
    // The thief's access token and socket stop at once, not 30 s or 15 min
    // later (audit 2026-11-14, SEC-03).
    expect(sessionCache.isKnownLive("rt-1")).toBe(false);
    expect(events.disconnectSession).toHaveBeenCalledWith("rt-1");
  });

  // Two tabs share the cookies, hence the expiry: both refresh with the
  // same token within milliseconds. The loser isn't a thief.
  it("keeps the session when another tab rotated the token a moment ago", async () => {
    const { service, prisma } = makeService();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue(null);
    (prisma.consumedRefreshToken.findUnique as Mock).mockResolvedValue({
      sessionId: "rt-1",
      createdAt: new Date(Date.now() - 2_000),
    });

    await expect(service.refresh("just-rotated")).rejects.toMatchObject({
      code: ErrorCode.AuthRefreshSuperseded,
    });
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  describe("given the token before the current one", () => {
    const withPredecessor = (rotatedMsAgo: number) => {
      const made = makeService();
      (made.prisma.refreshToken.findUnique as Mock).mockImplementation(
        ({ where }: { where: { previousTokenHash?: string } }) =>
          Promise.resolve(
            where.previousTokenHash === hashToken("kept-token")
              ? {
                  id: "rt-1",
                  tokenHash: hashToken("lost-token"),
                  lastUsedAt: new Date(Date.now() - rotatedMsAgo),
                  expiresAt: new Date(Date.now() + 60_000),
                  user: makeUser(),
                }
              : null,
          ),
      );
      return made;
    };

    // The phone closed the app before saving the cookie it was sent.
    it("rotates again, consuming the token that never arrived", async () => {
      const { service, prisma } = withPredecessor(60_000);

      const tokens = await service.refresh("kept-token");

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { id: "rt-1", tokenHash: hashToken("lost-token") },
        data: expect.objectContaining({
          tokenHash: hashToken(tokens.refreshToken!),
          previousTokenHash: hashToken("kept-token"),
        }),
      });
      expect(prisma.consumedRefreshToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ tokenHash: hashToken("lost-token") }),
      });
      expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
    });

    it("leaves the refresh cookie another tab received a moment ago", async () => {
      const { service, prisma } = withPredecessor(2_000);

      const tokens = await service.refresh("kept-token");

      expect(tokens).toEqual({ accessToken: expect.any(String) });
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });

    it("signs the session out", async () => {
      const { service, prisma } = withPredecessor(60_000);

      await service.logout("kept-token");

      expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
        where: { id: "rt-1" },
      });
    });
  });

  it("keeps the session when a concurrent rotation wins the compare-and-swap", async () => {
    const { service, prisma } = makeService();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "rt-1",
      tokenHash: hashToken("old-token"),
      expiresAt: new Date(Date.now() + 1000),
      user: makeUser(),
    });
    (prisma.refreshToken.updateMany as Mock).mockResolvedValue({ count: 0 });

    const tokens = await service.refresh("old-token");
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toBeUndefined();
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it("throws AppException(auth.invalid_refresh_token) when the stored session already expired", async () => {
    const { service, prisma, events } = makeService();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "rt-1",
      expiresAt: new Date(Date.now() - 1000),
      user: makeUser(),
    });

    await expect(service.refresh("some-token")).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidRefreshToken,
    });
    expect(events.disconnectSession).toHaveBeenCalledWith("rt-1");
  });

  // The sign-in page has no other way to name a self-host's operator.
  it("tells a suspended member of a self-host whom to write to", async () => {
    const { service, prisma } = makeService(undefined, undefined, {
      WEB_ORIGIN: "https://media.example.org",
      MAIL_SUPPORT_ADDRESS: "help@media.example.org",
    });
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "rt-1",
      expiresAt: new Date(Date.now() + 60_000),
      user: makeUser({ suspendedUntil: new Date(Date.now() + 86_400_000) }),
    });

    await expect(service.refresh("some-token")).rejects.toMatchObject({
      params: { contact: "help@media.example.org" },
    });
  });

  it("names nobody while the self-host has set no contact", async () => {
    const { service, prisma } = makeService(undefined, undefined, {
      WEB_ORIGIN: "https://media.example.org",
    });
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "rt-1",
      expiresAt: new Date(Date.now() + 60_000),
      user: makeUser({ suspendedUntil: new Date(Date.now() + 86_400_000) }),
    });

    await expect(service.refresh("some-token")).rejects.toMatchObject({
      params: expect.not.objectContaining({ contact: expect.anything() }),
    });
  });

  it("ends a suspended account's session everywhere it is still open", async () => {
    const { service, prisma, sessionCache, events } = makeService();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "rt-1",
      expiresAt: new Date(Date.now() + 60_000),
      user: makeUser({ suspendedUntil: new Date(Date.now() + 86_400_000) }),
    });
    sessionCache.markLive("rt-1");

    await expect(service.refresh("some-token")).rejects.toMatchObject({
      code: ErrorCode.AuthAccountSuspended,
    });
    expect(sessionCache.isKnownLive("rt-1")).toBe(false);
    expect(events.disconnectSession).toHaveBeenCalledWith("rt-1");
  });

  it("rotates the stored token in place and returns a fresh pair", async () => {
    const { service, prisma, jwtService } = makeService();
    const user = makeUser();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "rt-1",
      tokenHash: hashToken("old-token"),
      expiresAt: new Date(Date.now() + 1000),
      user,
    });

    const tokens = await service.refresh("old-token");

    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toBeTruthy();
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "rt-1", tokenHash: hashToken("old-token") },
        data: expect.objectContaining({
          tokenHash: hashToken(tokens.refreshToken!),
        }),
      }),
    );
    expect(prisma.consumedRefreshToken.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sessionId: "rt-1",
        tokenHash: hashToken("old-token"),
      }),
    });
    // Purged daily with the other spent credentials, never per rotation.
    expect(prisma.consumedRefreshToken.deleteMany).not.toHaveBeenCalled();
    expect(jwtService.verifyAsync).toHaveBeenCalledWith(
      "old-token",
      expect.objectContaining({
        algorithms: ["HS256"],
        issuer: "loomkeep-api",
        audience: "loomkeep-refresh",
      }),
    );
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: user.id, sid: "rt-1" }),
      expect.objectContaining({
        algorithm: "HS256",
        issuer: "loomkeep-api",
        audience: "loomkeep-web",
      }),
    );
  });

  it("bumps lastActiveAt and clears any pending inactivity warning", async () => {
    const { service, prisma } = makeService();
    const user = makeUser();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "rt-1",
      tokenHash: hashToken("old-token"),
      expiresAt: new Date(Date.now() + 1000),
      user,
    });

    await service.refresh("old-token");

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: user.id },
      data: { lastActiveAt: expect.any(Date), inactivityWarningSentAt: null },
    });
  });
});

describe("AuthService.listSessions", () => {
  it("marks the signed cookie session as current without exposing its token", async () => {
    const { service, prisma } = makeService();
    const now = new Date();
    (prisma.refreshToken.findMany as Mock).mockResolvedValue([
      {
        id: "current-session",
        jti: "refresh-jti",
        userAgent: "Browser",
        createdAt: now,
        lastUsedAt: now,
      },
    ]);

    await expect(
      service.listSessions("user-1", "current-session"),
    ).resolves.toEqual([
      {
        id: "current-session",
        jti: "refresh-jti",
        isCurrent: true,
        userAgent: "Browser",
        createdAt: now.toISOString(),
        lastUsedAt: now.toISOString(),
      },
    ]);
  });

  it("prunes expired sessions before listing, so dead ones don't linger as phantom devices", async () => {
    const { service, prisma } = makeService();
    (prisma.refreshToken.findMany as Mock).mockResolvedValue([]);

    await service.listSessions("user-1");

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", expiresAt: { lt: expect.any(Date) } },
    });
    expect(prisma.refreshToken.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user-1" } }),
    );
  });
});

describe("AuthService.revokeAllSessions", () => {
  it("deletes every refresh token for the account, no exception", async () => {
    const { service, prisma } = makeService();

    await service.revokeAllSessions("user-1");

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
    });
  });

  // SEC-07: the admin "forcer la déconnexion" action must take effect on the
  // very next request, not after the JwtAuthGuard session cache's TTL —
  // deleting the RefreshToken row alone isn't enough.
  it("evicts every revoked session from the session cache and disconnects its socket", async () => {
    const { service, prisma, sessionCache, events } = makeService();
    (prisma.refreshToken.findMany as Mock).mockResolvedValue([
      { id: "session-a" },
      { id: "session-b" },
    ]);
    sessionCache.markLive("session-a");
    sessionCache.markLive("session-b");

    await service.revokeAllSessions("user-1");

    expect(sessionCache.isKnownLive("session-a")).toBe(false);
    expect(sessionCache.isKnownLive("session-b")).toBe(false);
    expect(events.disconnectSession).toHaveBeenCalledWith("session-a");
    expect(events.disconnectSession).toHaveBeenCalledWith("session-b");
  });
});

describe("AuthService.revokeOtherSessions", () => {
  it("keeps the session identified by the signed access-token sid", async () => {
    const { service, prisma } = makeService();

    await service.revokeOtherSessions("user-1", "current-session");

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", id: { not: "current-session" } },
    });
  });

  it("evicts the revoked sessions from the cache but keeps the current one, and disconnects only the revoked socket", async () => {
    const { service, prisma, sessionCache, events } = makeService();
    (prisma.refreshToken.findMany as Mock).mockResolvedValue([
      { id: "session-b" },
    ]);
    sessionCache.markLive("current-session");
    sessionCache.markLive("session-b");

    await service.revokeOtherSessions("user-1", "current-session");

    expect(sessionCache.isKnownLive("session-b")).toBe(false);
    expect(sessionCache.isKnownLive("current-session")).toBe(true);
    expect(events.disconnectSession).toHaveBeenCalledWith("session-b");
    expect(events.disconnectSession).not.toHaveBeenCalledWith(
      "current-session",
    );
  });
});

describe("AuthService.revokeSession", () => {
  it("deletes the session only within its owner's account", async () => {
    const { service, prisma } = makeService();

    await service.revokeSession("user-1", "session-b");

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { id: "session-b", userId: "user-1" },
    });
  });

  it("evicts the revoked session from the cache and disconnects its socket, leaving the others", async () => {
    const { service, sessionCache, events } = makeService();
    sessionCache.markLive("session-a");
    sessionCache.markLive("session-b");

    await service.revokeSession("user-1", "session-b");

    expect(sessionCache.isKnownLive("session-b")).toBe(false);
    expect(sessionCache.isKnownLive("session-a")).toBe(true);
    expect(events.disconnectSession).toHaveBeenCalledWith("session-b");
    expect(events.disconnectSession).toHaveBeenCalledTimes(1);
  });
});

describe("AuthService.logout", () => {
  it("deletes the refresh token matching the presented value's hash", async () => {
    const { service, prisma } = makeService();

    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "session-a",
    });

    await service.logout("some-refresh-token");

    expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tokenHash: hashToken("some-refresh-token") },
      }),
    );
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { id: "session-a" },
    });
  });

  it("evicts the logged-out session from the cache and disconnects its socket", async () => {
    const { service, prisma, sessionCache, events } = makeService();
    (prisma.refreshToken.findUnique as Mock).mockResolvedValue({
      id: "session-a",
    });
    sessionCache.markLive("session-a");

    await service.logout("some-refresh-token");

    expect(sessionCache.isKnownLive("session-a")).toBe(false);
    expect(events.disconnectSession).toHaveBeenCalledWith("session-a");
  });
});

describe("AuthService.requestPasswordReset", () => {
  it("does nothing when the email is unknown", async () => {
    const { service, prisma, mail } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue(null);

    await service.requestPasswordReset("nobody@example.com");

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(sentTemplates(mail)).not.toContain("passwordResetLink");
  });

  it("issues a token, clears any previous ones and emails the link", async () => {
    const { service, prisma, mail } = makeService();
    const user = makeUser();
    (prisma.user.findUnique as Mock).mockResolvedValue(user);

    await service.requestPasswordReset(user.email);

    expect(prisma.userToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: user.id, type: "PASSWORD_RESET" },
    });
    expect(prisma.userToken.create).toHaveBeenCalledTimes(1);
    const createArgs = (prisma.userToken.create as Mock).mock.calls[0][0];
    expect(createArgs.data.userId).toBe(user.id);
    expect(createArgs.data.type).toBe("PASSWORD_RESET");

    expect(mail.send).toHaveBeenCalledWith(
      "passwordResetLink",
      { email: user.email, locale: user.locale },
      expect.any(String),
    );
    const [, , token] = (mail.send as Mock).mock.calls[0];
    expect(createArgs.data.tokenHash).toBe(hashToken(token));
  });
});

describe("AuthService.requestPasswordReset timing", () => {
  it("answers without waiting for the email, so the delay doesn't reveal an account", async () => {
    const { service, prisma, mail } = makeService();
    const user = makeUser();
    (prisma.user.findUnique as Mock).mockResolvedValue(user);
    // A slow SMTP relay: the request must not hang on it.
    (mail.send as Mock).mockReturnValue(new Promise(() => {}));

    await expect(
      service.requestPasswordReset(user.email),
    ).resolves.toBeUndefined();
  });

  it("still answers when the email fails to go out", async () => {
    const { service, prisma, mail } = makeService();
    const user = makeUser();
    (prisma.user.findUnique as Mock).mockResolvedValue(user);
    (mail.send as Mock).mockRejectedValue(new Error("SMTP down"));

    await expect(
      service.requestPasswordReset(user.email),
    ).resolves.toBeUndefined();
  });
});

describe("AuthService.requestPasswordReset for an administrator", () => {
  it("waits for the email and reports a failed send", async () => {
    const { service, prisma, mail } = makeService();
    const user = makeUser();
    (prisma.user.findUnique as Mock).mockResolvedValue(user);
    (mail.sendRequired as Mock).mockRejectedValue(
      new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.MailSendFailed,
      ),
    );

    await expect(
      service.requestPasswordReset(user.email, { required: true }),
    ).rejects.toMatchObject({ code: ErrorCode.MailSendFailed });
    expect(mail.sendRequired).toHaveBeenCalledWith(
      "passwordResetLink",
      { email: user.email, locale: user.locale },
      expect.any(String),
    );
  });
});

describe("AuthService.resetPassword", () => {
  it("throws AppException(auth.invalid_reset_token) when the token is unknown", async () => {
    const { service, prisma } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue(null);

    await expect(
      service.resetPassword("bad-token", "new-password"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthInvalidResetToken });
  });

  it("throws AppException(auth.invalid_reset_token) when the token has expired", async () => {
    const { service, prisma } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue({
      userId: "user-1",
      type: "PASSWORD_RESET",
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(
      service.resetPassword("expired-token", "new-password"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthInvalidResetToken });
  });

  it("throws AppException(auth.invalid_reset_token) when the token is of the wrong type", async () => {
    const { service, prisma } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue({
      userId: "user-1",
      type: "EMAIL_VERIFICATION",
      expiresAt: new Date(Date.now() + 1000),
    });

    await expect(
      service.resetPassword("verify-token", "new-password"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthInvalidResetToken });
  });

  it("throws AppException(auth.password_breached) when the new password has appeared in a data breach", async () => {
    const { service, prisma, hibp } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue({
      userId: "user-1",
      type: "PASSWORD_RESET",
      expiresAt: new Date(Date.now() + 1000),
      user: makeUser(),
    });
    (hibp.isPasswordPwned as Mock).mockResolvedValue(true);

    await expect(
      service.resetPassword("good-token", "pwned-password"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthPasswordBreached });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("updates the password, revokes every session and reset token, disconnects every live socket, and emails a confirmation", async () => {
    const { service, prisma, mail, security, events, sessionCache } =
      makeService();
    const user = makeUser();
    (prisma.userToken.findUnique as Mock).mockResolvedValue({
      userId: "user-1",
      type: "PASSWORD_RESET",
      expiresAt: new Date(Date.now() + 1000),
      user,
    });
    (prisma.refreshToken.findMany as Mock).mockResolvedValue([
      { id: "session-a" },
      { id: "session-b" },
    ]);
    sessionCache.markLive("session-a");
    sessionCache.markLive("session-b");

    await service.resetPassword("good-token", "brand-new-password");

    expect(sessionCache.isKnownLive("session-a")).toBe(false);
    expect(sessionCache.isKnownLive("session-b")).toBe(false);

    const updateArgs = (prisma.user.update as Mock).mock.calls[0][0];
    expect(updateArgs.where).toEqual({ id: "user-1" });
    expect(
      await bcrypt.compare("brand-new-password", updateArgs.data.passwordHash),
    ).toBe(true);
    expect(prisma.userToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", type: "PASSWORD_RESET" },
    });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
    });
    expect(mail.send).toHaveBeenCalledWith(
      "passwordChanged",
      {
        email: user.email,
        locale: user.locale,
      },
      0,
      new Date("2026-10-03T10:15:00Z"),
    );
    expect(security.record).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "PASSWORD_RESET",
        userId: "user-1",
      }),
    );
    expect(events.disconnectSession).toHaveBeenCalledWith("session-a");
    expect(events.disconnectSession).toHaveBeenCalledWith("session-b");
  });
});

describe("AuthService.resendVerificationEmail", () => {
  it("throws AppException(auth.account_not_found) when the account doesn't exist", async () => {
    const { service, prisma } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue(null);

    await expect(service.resendVerificationEmail("nobody")).rejects.toThrow(
      AppException,
    );
    await expect(
      service.resendVerificationEmail("nobody"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthAccountNotFound });
  });

  it("throws AppException(auth.already_verified) when already verified", async () => {
    const { service, prisma, mail } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue(
      makeUser({ emailVerified: true }),
    );

    await expect(
      service.resendVerificationEmail("user-1"),
    ).rejects.toMatchObject({
      code: ErrorCode.AuthAlreadyVerified,
    });
    expect(sentTemplates(mail)).not.toContain("verifyEmail");
  });

  it("replaces any previous token and emails a fresh link", async () => {
    const { service, prisma, mail } = makeService();
    const user = makeUser({ emailVerified: false });
    (prisma.user.findUnique as Mock).mockResolvedValue(user);

    await service.resendVerificationEmail("user-1");

    expect(prisma.userToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", type: "EMAIL_VERIFICATION" },
    });
    expect(prisma.userToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "user-1",
          type: "EMAIL_VERIFICATION",
        }),
      }),
    );
    // An administrator or the member is waiting on it: a failed send shows.
    expect(mail.sendRequired).toHaveBeenCalledWith(
      "verifyEmail",
      { email: user.email, locale: user.locale },
      expect.any(String),
    );
  });
});

describe("AuthService.verifyEmail", () => {
  it("throws AppException(auth.invalid_verification_token) when the token is unknown", async () => {
    const { service, prisma } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue(null);

    await expect(service.verifyEmail("bad-token")).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidVerificationToken,
    });
  });

  it("throws AppException(auth.invalid_verification_token) when the token has expired", async () => {
    const { service, prisma } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue({
      userId: "user-1",
      type: "EMAIL_VERIFICATION",
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(service.verifyEmail("expired-token")).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidVerificationToken,
    });
  });

  it("throws AppException(auth.invalid_verification_token) when the token is of the wrong type", async () => {
    const { service, prisma } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue({
      userId: "user-1",
      type: "PASSWORD_RESET",
      expiresAt: new Date(Date.now() + 1000),
    });

    await expect(service.verifyEmail("reset-token")).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidVerificationToken,
    });
  });

  it("marks the account verified and clears its verification tokens", async () => {
    const { service, prisma } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue({
      userId: "user-1",
      type: "EMAIL_VERIFICATION",
      expiresAt: new Date(Date.now() + 1000),
    });

    await service.verifyEmail("good-token");

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { emailVerified: true },
    });
    expect(prisma.userToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1", type: "EMAIL_VERIFICATION" },
    });
  });

  it("tells the account's open screens that the address is confirmed", async () => {
    const { service, prisma, events } = makeService();
    (prisma.userToken.findUnique as Mock).mockResolvedValue({
      userId: "user-1",
      type: "EMAIL_VERIFICATION",
      expiresAt: new Date(Date.now() + 1000),
    });

    await service.verifyEmail("good-token");

    expect(events.emitToUser).toHaveBeenCalledWith(
      "user-1",
      RealtimeEvent.EMAIL_VERIFIED,
    );
  });
});

describe("AuthService.login — MFA challenge", () => {
  it("returns mfaRequired without opening a session when a method is enabled", async () => {
    const { service, prisma } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, mfaTotpEnabled: true });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.mfaLoginChallenge.create as Mock).mockResolvedValue({
      id: "challenge-1",
    });

    const result = await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(result).toEqual({
      mfaRequired: true,
      challengeId: "challenge-1",
      availableMethods: ["totp", "recovery"],
    });
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it("sends the emailed code and includes it as an available method", async () => {
    const { service, prisma, mail } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, mfaEmailEnabled: true });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.mfaLoginChallenge.create as Mock).mockResolvedValue({
      id: "challenge-1",
    });

    const result = await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(mail.sendRequired).toHaveBeenCalledWith(
      "mfaEmailCode",
      { email: user.email, locale: user.locale },
      expect.stringMatching(/^\d{6}$/),
    );
    expect(result).toMatchObject({ availableMethods: ["email", "recovery"] });
  });

  it("does NOT send the email code when TOTP is also enabled — only once the user picks it", async () => {
    const { service, prisma, mail } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({
      passwordHash,
      mfaTotpEnabled: true,
      mfaEmailEnabled: true,
    });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.mfaLoginChallenge.create as Mock).mockResolvedValue({
      id: "challenge-1",
    });

    const result = await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(sentTemplates(mail)).not.toContain("mfaEmailCode");
    expect(result).toMatchObject({
      availableMethods: ["totp", "email", "recovery"],
    });
    expect(prisma.mfaLoginChallenge.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          emailCodeHash: undefined,
          emailCodeExpiresAt: undefined,
        }),
      }),
    );
  });

  // Regression: the eager-send guard originally only checked the TOTP flag,
  // so an account with email + a security key (no TOTP) still got an
  // unwanted email code on every login even when the user meant to use
  // their key instead.
  it("does NOT send the email code when WebAuthn is also enabled — only once the user picks email", async () => {
    const { service, prisma, mail, webauthn } = makeService();
    const passwordHash = await bcrypt.hash("correct-password", 4);
    const user = makeUser({ passwordHash, mfaEmailEnabled: true });
    (prisma.user.findFirst as Mock).mockResolvedValue(user);
    (prisma.mfaLoginChallenge.create as Mock).mockResolvedValue({
      id: "challenge-1",
    });
    (webauthn.hasCredentials as Mock).mockResolvedValue(true);

    const result = await service.login({
      identifier: "alice@example.com",
      password: "correct-password",
    });

    expect(sentTemplates(mail)).not.toContain("mfaEmailCode");
    expect(result).toMatchObject({
      availableMethods: ["email", "webauthn", "recovery"],
    });
  });
});

describe("AuthService.resendMfaEmailCode", () => {
  it("generates and sends a code even when none was sent yet (first pick of the email method)", async () => {
    const { service, prisma, mail } = makeService();
    const user = makeUser({ mfaTotpEnabled: true, mfaEmailEnabled: true });
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      userId: user.id,
      totpAllowed: true,
      emailAllowed: true,
      emailCodeHash: null,
      emailCodeExpiresAt: null,
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });

    await service.resendMfaEmailCode("challenge-1");

    expect(mail.sendRequired).toHaveBeenCalledWith(
      "mfaEmailCode",
      { email: user.email, locale: user.locale },
      expect.stringMatching(/^\d{6}$/),
    );
    expect(prisma.mfaLoginChallenge.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "challenge-1" } }),
    );
  });

  it("rejects when the method isn't actually allowed on this challenge", async () => {
    const { service, prisma } = makeService();
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      emailAllowed: false,
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(
      service.resendMfaEmailCode("challenge-1"),
    ).rejects.toMatchObject({
      code: ErrorCode.AuthInvalidMfaChallenge,
    });
  });
});

describe("AuthService.verifyMfaLogin", () => {
  // A new challenge is one password sign-in away: without an account-wide
  // limit, 5 tries per challenge allowed ~50 guesses a minute per IP (audit
  // 2026-11-14, SEC-05).
  describe("account-wide lock", () => {
    const totpChallenge = () => {
      const user = makeUser({ mfaTotpEnabled: true, mfaTotpSecretEnc: "enc" });
      return {
        id: "challenge-1",
        userId: user.id,
        totpAllowed: true,
        emailAllowed: false,
        emailCodeHash: null,
        emailCodeExpiresAt: null,
        attempts: 0,
        expiresAt: new Date(Date.now() + 60_000),
        user,
      };
    };

    const minutesAgo = (minutes: number) => ({
      createdAt: new Date(Date.now() - minutes * 60_000),
    });

    it("refuses codes for 15 minutes after three locked challenges in an hour", async () => {
      const { service, prisma, mfa } = makeService();
      (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue(
        totpChallenge(),
      );
      (prisma.securityEvent.findMany as Mock).mockResolvedValue([
        minutesAgo(2),
        minutesAgo(20),
        minutesAgo(40),
      ]);

      await expect(
        service.verifyMfaLogin("challenge-1", "123456"),
      ).rejects.toMatchObject({ code: ErrorCode.AuthMfaAccountLocked });
      // Refused before a try is taken or a code is even checked.
      expect(prisma.mfaLoginChallenge.update).not.toHaveBeenCalled();
      expect(mfa.acceptTotpCode).not.toHaveBeenCalled();
      expect(prisma.securityEvent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: "user-1",
            type: "MFA_CHALLENGE_LOCKED",
          }),
          take: 3,
        }),
      );
    });

    it("lets codes through again once 15 minutes have passed", async () => {
      const { service, prisma, mfa } = makeService();
      (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue(
        totpChallenge(),
      );
      (prisma.securityEvent.findMany as Mock).mockResolvedValue([
        minutesAgo(16),
        minutesAgo(30),
        minutesAgo(50),
      ]);
      (mfa.acceptTotpCode as Mock).mockResolvedValue("accepted");

      await expect(
        service.verifyMfaLogin("challenge-1", "123456"),
      ).resolves.toMatchObject({ user: { id: "user-1" } });
    });

    it("doesn't lock below three locked challenges", async () => {
      const { service, prisma, mfa } = makeService();
      (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue(
        totpChallenge(),
      );
      (prisma.securityEvent.findMany as Mock).mockResolvedValue([
        minutesAgo(1),
        minutesAgo(2),
      ]);
      (mfa.acceptTotpCode as Mock).mockResolvedValue("accepted");

      await expect(
        service.verifyMfaLogin("challenge-1", "123456"),
      ).resolves.toMatchObject({ user: { id: "user-1" } });
    });
  });

  it("accepts a valid TOTP code and completes the session", async () => {
    const { service, prisma, mfa } = makeService();
    const user = makeUser({ mfaTotpEnabled: true, mfaTotpSecretEnc: "enc" });
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      userId: user.id,
      totpAllowed: true,
      emailAllowed: false,
      emailCodeHash: null,
      emailCodeExpiresAt: null,
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });
    (mfa.acceptTotpCode as Mock).mockResolvedValue("accepted");

    const result = await service.verifyMfaLogin("challenge-1", "123456");

    expect(result.user.id).toBe(user.id);
    expect(result.tokens.accessToken).toBeTruthy();
    expect(prisma.mfaLoginChallenge.delete).toHaveBeenCalledWith({
      where: { id: "challenge-1" },
    });
  });

  it("falls back to a valid recovery code when TOTP/email don't match", async () => {
    const { service, prisma, mfa } = makeService();
    const user = makeUser({ mfaTotpEnabled: true, mfaTotpSecretEnc: "enc" });
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      userId: user.id,
      totpAllowed: true,
      emailAllowed: false,
      emailCodeHash: null,
      emailCodeExpiresAt: null,
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });
    (mfa.acceptTotpCode as Mock).mockResolvedValue("invalid");
    (mfa.verifyRecoveryCode as Mock).mockResolvedValue(true);

    const result = await service.verifyMfaLogin("challenge-1", "ABCDE12345");
    expect(result.user.id).toBe(user.id);
  });

  it("increments attempts on an invalid code without consuming the challenge", async () => {
    const { service, prisma, mfa } = makeService();
    const user = makeUser({ mfaTotpEnabled: true, mfaTotpSecretEnc: "enc" });
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      userId: user.id,
      totpAllowed: true,
      emailAllowed: false,
      emailCodeHash: null,
      emailCodeExpiresAt: null,
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });
    (mfa.acceptTotpCode as Mock).mockResolvedValue("invalid");
    (mfa.verifyRecoveryCode as Mock).mockResolvedValue(false);

    await expect(
      service.verifyMfaLogin("challenge-1", "000000"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthMfaInvalidCode });
    expect(prisma.mfaLoginChallenge.update).toHaveBeenCalledWith({
      where: { id: "challenge-1", attempts: { lt: 5 } },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    expect(prisma.mfaLoginChallenge.delete).not.toHaveBeenCalled();
    expect(prisma.mfaLoginChallenge.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes the challenge once the attempt cap is reached", async () => {
    const { service, prisma, mfa } = makeService();
    const user = makeUser({ mfaTotpEnabled: true, mfaTotpSecretEnc: "enc" });
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      userId: user.id,
      totpAllowed: true,
      emailAllowed: false,
      emailCodeHash: null,
      emailCodeExpiresAt: null,
      attempts: 4,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });
    (prisma.mfaLoginChallenge.update as Mock).mockResolvedValue({
      attempts: 5,
    });
    (mfa.acceptTotpCode as Mock).mockResolvedValue("invalid");
    (mfa.verifyRecoveryCode as Mock).mockResolvedValue(false);

    await expect(
      service.verifyMfaLogin("challenge-1", "000000"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthMfaTooManyAttempts });
    expect(prisma.mfaLoginChallenge.deleteMany).toHaveBeenCalledWith({
      where: { id: "challenge-1" },
    });
  });

  it("refuses to even check a code once parallel guesses have spent every attempt", async () => {
    const { service, prisma, mfa } = makeService();
    const user = makeUser({ mfaTotpEnabled: true, mfaTotpSecretEnc: "enc" });
    // Read before the other requests incremented it: still looks fresh.
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      userId: user.id,
      totpAllowed: true,
      emailAllowed: false,
      emailCodeHash: null,
      emailCodeExpiresAt: null,
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });
    (prisma.mfaLoginChallenge.update as Mock).mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Record to update not found", {
        code: "P2025",
        clientVersion: "test",
      }),
    );

    await expect(
      service.verifyMfaLogin("challenge-1", "123456"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthMfaTooManyAttempts });
    expect(mfa.acceptTotpCode).not.toHaveBeenCalled();
    expect(prisma.mfaLoginChallenge.deleteMany).toHaveBeenCalledWith({
      where: { id: "challenge-1" },
    });
  });

  it("accepts a valid emailed code, compared in constant time", async () => {
    const { service, prisma } = makeService();
    const user = makeUser({ mfaEmailEnabled: true });
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      userId: user.id,
      totpAllowed: false,
      emailAllowed: true,
      emailCodeHash: hashToken("654321"),
      emailCodeExpiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });

    const result = await service.verifyMfaLogin("challenge-1", "654321");

    expect(result.user.id).toBe(user.id);
    expect(prisma.mfaLoginChallenge.delete).toHaveBeenCalledWith({
      where: { id: "challenge-1" },
    });
  });

  it("rejects a wrong emailed code", async () => {
    const { service, prisma } = makeService();
    const user = makeUser({ mfaEmailEnabled: true });
    (prisma.mfaLoginChallenge.findUnique as Mock).mockResolvedValue({
      id: "challenge-1",
      userId: user.id,
      totpAllowed: false,
      emailAllowed: true,
      emailCodeHash: hashToken("654321"),
      emailCodeExpiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      expiresAt: new Date(Date.now() + 60_000),
      user,
    });

    await expect(
      service.verifyMfaLogin("challenge-1", "000000"),
    ).rejects.toMatchObject({ code: ErrorCode.AuthMfaInvalidCode });
  });
});

// A self-host has the terms its operator points at, or none at all.
describe("AuthService.register, terms", () => {
  const signUp = {
    email: "alice@example.com",
    password: "secret1234",
    displayName: "Alice",
    certifiedAge: true,
  };
  const selfHost = { WEB_ORIGIN: "https://media.example.org" };

  async function consentOf(env: Record<string, string>, accepted?: boolean) {
    const { service, prisma } = makeService(undefined, undefined, env);
    (prisma.user.create as Mock).mockRejectedValue(new Error("stop here"));

    await expect(
      service.register({ ...signUp, acceptedTerms: accepted }),
    ).rejects.toThrow("stop here");

    return (prisma.user.create as Mock).mock.calls[0][0].data.consent.create;
  }

  it.each([
    ["loomkeep.app", {}],
    [
      "a self-host with terms",
      { ...selfHost, TERMS_URL: "https://example.org/terms" },
    ],
    [
      "a self-host with a privacy policy",
      { ...selfHost, PRIVACY_URL: "https://example.org/privacy" },
    ],
  ])("requires acceptance on %s", async (_, env) => {
    const { service, prisma } = makeService(undefined, undefined, env);

    await expect(service.register(signUp)).rejects.toMatchObject({
      code: ErrorCode.AuthTermsRequired,
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("records nothing accepted on a self-host without texts", async () => {
    const consent = await consentOf(selfHost);

    expect(consent.acceptedTermsAt).toBeNull();
    expect(consent.acceptedTermsVersion).toBeNull();
  });

  it("records the date but no version for an operator's own texts", async () => {
    const consent = await consentOf(
      { ...selfHost, TERMS_URL: "https://example.org/terms" },
      true,
    );

    expect(consent.acceptedTermsAt).toBeInstanceOf(Date);
    expect(consent.acceptedTermsVersion).toBeNull();
  });
});

// The way out of a forgotten password on an instance that can't send e-mail.
describe("AuthService.issuePasswordResetUrl", () => {
  const selfHost = { WEB_ORIGIN: "https://media.example.org/" };

  it("refuses once the instance can e-mail the link itself", async () => {
    const { service, prisma, mail } = makeService(
      undefined,
      undefined,
      selfHost,
    );
    (mail.isConfigured as Mock).mockReturnValue(true);

    await expect(service.issuePasswordResetUrl("u1")).rejects.toMatchObject({
      code: ErrorCode.AdminResetLinkMailConfigured,
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("answers not found for an account that doesn't exist", async () => {
    const { service, prisma } = makeService(undefined, undefined, selfHost);
    (prisma.user.findUnique as Mock).mockResolvedValue(null);

    await expect(service.issuePasswordResetUrl("u1")).rejects.toMatchObject({
      code: ErrorCode.UserNotFound,
    });
  });

  it("returns a reset page link carrying a fresh token", async () => {
    const { service, prisma } = makeService(undefined, undefined, selfHost);
    (prisma.user.findUnique as Mock).mockResolvedValue({
      id: "u1",
      username: "camille",
    });

    const { url, username } = await service.issuePasswordResetUrl("u1");

    expect(username).toBe("camille");
    expect(url).toMatch(
      /^https:\/\/media\.example\.org\/reset-password\?token=[0-9a-f]{64}$/,
    );
  });
});
