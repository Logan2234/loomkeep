import type { ConfigService } from "@nestjs/config";
import type {
  User,
  WebauthnChallenge,
  WebauthnCredential,
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { vi } from "vitest";
import type { EventsGateway } from "../events/events.gateway";
import type { PrismaService } from "../prisma/prisma.service";
import type { SecurityEventService } from "../security/security-event.service";
import type { MfaService } from "./mfa.service";
import { SessionCacheService } from "./session-cache.service";
import { WebauthnService } from "./webauthn.service";

const CURRENT_PASSWORD = "correct";
const CURRENT_PASSWORD_HASH = bcrypt.hashSync(CURRENT_PASSWORD, 4);

vi.mock("@simplewebauthn/server", () => ({
  generateRegistrationOptions: vi.fn().mockResolvedValue({
    challenge: "reg-challenge",
  }),
  verifyRegistrationResponse: vi.fn(),
  generateAuthenticationOptions: vi.fn().mockResolvedValue({
    challenge: "auth-challenge",
  }),
  verifyAuthenticationResponse: vi.fn(),
}));

/** A User row, with its UserMfa row's passwordless flag beside it. */
type TestUser = User & { passwordlessEnabled: boolean };

function makeUser(overrides: Partial<TestUser> = {}): TestUser {
  return {
    id: "user-1",
    passwordHash: CURRENT_PASSWORD_HASH,
    passwordlessEnabled: false,
    ...overrides,
  } as TestUser;
}

function makeCredential(
  overrides: Partial<WebauthnCredential> = {},
): WebauthnCredential {
  return {
    id: "cred-1",
    userId: "user-1",
    credentialId: "credential-id-1",
    publicKey: Buffer.from("public-key"),
    counter: 0n,
    deviceType: "singleDevice",
    backedUp: false,
    transports: [],
    name: "YubiKey bureau",
    createdAt: new Date(),
    lastUsedAt: null,
    ...overrides,
  } as WebauthnCredential;
}

function makeService() {
  const credentials = new Map<string, WebauthnCredential>();
  const challenges = new Map<string, WebauthnChallenge>();
  const users = new Map<string, TestUser>([["user-1", makeUser()]]);

  const setPasswordless = (userId: string, enabled: boolean) => {
    users.get(userId)!.passwordlessEnabled = enabled;
  };

  const prisma = {
    user: {
      // Read for the locale the default credential name is written in.
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(users.get(where.id) ?? null),
      ),
      findUniqueOrThrow: vi.fn(({ where }: { where: { id: string } }) => {
        const user = users.get(where.id);
        if (!user) throw new Error("not found");
        return Promise.resolve(user);
      }),
      update: vi.fn(
        ({ where, data }: { where: { id: string }; data: Partial<User> }) => {
          const user = users.get(where.id)!;
          Object.assign(user, data);
          return Promise.resolve(user);
        },
      ),
    },
    userMfa: {
      findUnique: vi.fn(({ where }: { where: { userId: string } }) =>
        Promise.resolve(users.get(where.userId) ?? null),
      ),
      updateMany: vi.fn(
        ({
          where,
          data,
        }: {
          where: { userId: string; passwordlessEnabled: boolean };
          data: { passwordlessEnabled: boolean };
        }) => {
          const user = users.get(where.userId);

          if (user?.passwordlessEnabled !== where.passwordlessEnabled) {
            return Promise.resolve({ count: 0 });
          }

          setPasswordless(where.userId, data.passwordlessEnabled);
          return Promise.resolve({ count: 1 });
        },
      ),
      upsert: vi.fn(
        ({
          where,
          update,
        }: {
          where: { userId: string };
          update: { passwordlessEnabled: boolean };
        }) => {
          setPasswordless(where.userId, update.passwordlessEnabled);
          return Promise.resolve(users.get(where.userId));
        },
      ),
    },
    webauthnCredential: {
      count: vi.fn(({ where }: { where: { userId: string } }) =>
        Promise.resolve(
          [...credentials.values()].filter((c) => c.userId === where.userId)
            .length,
        ),
      ),
      findMany: vi.fn(({ where }: { where: { userId: string } }) =>
        Promise.resolve(
          [...credentials.values()].filter((c) => c.userId === where.userId),
        ),
      ),
      findUnique: vi.fn(
        ({ where }: { where: { id?: string; credentialId?: string } }) =>
          Promise.resolve(
            [...credentials.values()].find((c) =>
              where.id
                ? c.id === where.id
                : c.credentialId === where.credentialId,
            ) ?? null,
          ),
      ),
      create: vi.fn(({ data }: { data: Partial<WebauthnCredential> }) => {
        const row = {
          id: "cred-new",
          createdAt: new Date(),
          lastUsedAt: null,
          ...data,
        } as WebauthnCredential;
        credentials.set(row.id, row);
        return Promise.resolve(row);
      }),
      delete: vi.fn(({ where }: { where: { id: string } }) => {
        const row = credentials.get(where.id);
        credentials.delete(where.id);
        return Promise.resolve(row);
      }),
      update: vi.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<WebauthnCredential>;
        }) => {
          const row = credentials.get(where.id)!;
          Object.assign(row, data);
          return Promise.resolve(row);
        },
      ),
    },
    webauthnChallenge: {
      create: vi.fn(({ data }: { data: Omit<WebauthnChallenge, "id"> }) => {
        const row = {
          id: `challenge-${challenges.size}`,
          ...data,
        } as WebauthnChallenge;
        challenges.set(row.id, row);
        return Promise.resolve(row);
      }),
      findUnique: vi.fn(
        ({
          where,
          include,
        }: {
          where: { id: string };
          include?: { user?: boolean };
        }) => {
          const row = challenges.get(where.id);
          if (!row) return Promise.resolve(null);
          return Promise.resolve(
            include?.user
              ? { ...row, user: row.userId ? users.get(row.userId) : null }
              : row,
          );
        },
      ),
      delete: vi.fn(({ where }: { where: { id: string } }) => {
        challenges.delete(where.id);
        return Promise.resolve();
      }),
    },
    refreshToken: {
      findMany: vi.fn().mockResolvedValue([{ id: "session-2" }]),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  } as unknown as PrismaService;

  const configService = {
    getOrThrow: vi.fn(() => "https://loomkeep.app"),
    get: vi.fn(() => "refresh-secret"),
  } as unknown as ConfigService;

  const security = { record: vi.fn() } as unknown as SecurityEventService;
  const mfa = {
    ensureRecoveryCodes: vi.fn().mockResolvedValue(undefined),
  } as unknown as MfaService;
  const sessionCache = new SessionCacheService();
  const events = { disconnectSession: vi.fn() };

  return {
    service: new WebauthnService(
      prisma,
      configService,
      security,
      mfa,
      sessionCache,
      events as unknown as EventsGateway,
    ),
    sessionCache,
    events,
    prisma,
    configService,
    challenges,
    security,
    mfa,
    credentials,
    users,
  };
}

describe("WebauthnService.verifyRegistration", () => {
  it("stores the credential and records MFA_WEBAUTHN_ADDED on success", async () => {
    const { service, prisma, security } = makeService();
    const { verifyRegistrationResponse } =
      await import("@simplewebauthn/server");
    vi.mocked(verifyRegistrationResponse).mockResolvedValueOnce({
      verified: true,
      registrationInfo: {
        credential: {
          id: "credential-id-1",
          publicKey: new Uint8Array([1, 2, 3]),
          counter: 0,
          transports: ["usb"],
        },
        credentialDeviceType: "singleDevice",
        credentialBackedUp: false,
      },
    } as never);

    const { webauthnChallengeId } = await service.registrationOptions(
      "user-1",
      "alice@example.com",
      "alice@example.com",
    );

    const { credential } = await service.verifyRegistration("user-1", {
      webauthnChallengeId,
      response: {} as never,
      name: "YubiKey bureau",
    });

    expect(credential.name).toBe("YubiKey bureau");
    expect(prisma.webauthnCredential.create).toHaveBeenCalledOnce();
    expect(security.record).toHaveBeenCalledWith(
      expect.objectContaining({ type: "MFA_WEBAUTHN_ADDED", userId: "user-1" }),
    );
  });

  // A first passkey must generate the same recovery fallback as TOTP/email.
  it("generates recovery codes as it would for a first TOTP/email confirmation", async () => {
    const { service, mfa } = makeService();
    const { verifyRegistrationResponse } =
      await import("@simplewebauthn/server");
    vi.mocked(verifyRegistrationResponse).mockResolvedValueOnce({
      verified: true,
      registrationInfo: {
        credential: {
          id: "credential-id-1",
          publicKey: new Uint8Array([1, 2, 3]),
          counter: 0,
          transports: ["usb"],
        },
        credentialDeviceType: "singleDevice",
        credentialBackedUp: false,
      },
    } as never);
    vi.mocked(mfa.ensureRecoveryCodes).mockResolvedValueOnce(["AAAAA-BBBBB"]);

    const { webauthnChallengeId } = await service.registrationOptions(
      "user-1",
      "alice@example.com",
      "alice@example.com",
    );
    const { recoveryCodes } = await service.verifyRegistration("user-1", {
      webauthnChallengeId,
      response: {} as never,
      name: "YubiKey bureau",
    });

    expect(mfa.ensureRecoveryCodes).toHaveBeenCalledWith("user-1");
    expect(recoveryCodes).toEqual(["AAAAA-BBBBB"]);
  });

  it("accepts a passkey created in the Android app, whose origin is its signing key", async () => {
    const { service, configService } = makeService();
    vi.mocked(configService.get).mockImplementation((key: string) =>
      key === "ANDROID_APP_LINKS"
        ? "app.loomkeep=FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C"
        : undefined,
    );
    const { verifyRegistrationResponse } =
      await import("@simplewebauthn/server");
    vi.mocked(verifyRegistrationResponse).mockResolvedValueOnce({
      verified: false,
    } as never);

    const { webauthnChallengeId } = await service.registrationOptions(
      "user-1",
      "alice@example.com",
      "alice@example.com",
    );
    await service
      .verifyRegistration("user-1", {
        webauthnChallengeId,
        response: {} as never,
        name: "Bitwarden",
      })
      .catch(() => undefined);

    expect(verifyRegistrationResponse).toHaveBeenLastCalledWith(
      expect.objectContaining({
        expectedOrigin: [
          "https://loomkeep.app",
          "android:apk-key-hash:-sYXRdwJA3hvue3mKpYrOZ9zSPC7b4mbgzJmdZEDO5w",
        ],
      }),
    );
  });
});

describe("WebauthnService.removeCredential", () => {
  it("disables passwordless when the last credential is removed", async () => {
    const { service, credentials, users } = makeService();
    credentials.set("cred-1", makeCredential());
    users.set("user-1", makeUser({ passwordlessEnabled: true }));

    const result = await service.removeCredential(
      "user-1",
      "cred-1",
      CURRENT_PASSWORD,
    );

    expect(result.passwordlessDisabled).toBe(true);
    expect(users.get("user-1")?.passwordlessEnabled).toBe(false);
  });

  it("leaves passwordless untouched when other credentials remain", async () => {
    const { service, credentials, users } = makeService();
    credentials.set("cred-1", makeCredential({ id: "cred-1" }));
    credentials.set(
      "cred-2",
      makeCredential({ id: "cred-2", credentialId: "credential-id-2" }),
    );
    users.set("user-1", makeUser({ passwordlessEnabled: true }));

    const result = await service.removeCredential(
      "user-1",
      "cred-1",
      CURRENT_PASSWORD,
    );

    expect(result.passwordlessDisabled).toBe(false);
    expect(users.get("user-1")?.passwordlessEnabled).toBe(true);
  });
});

describe("WebauthnService.renameCredential", () => {
  it("updates the name and records MFA_WEBAUTHN_RENAMED", async () => {
    const { service, credentials, security } = makeService();
    credentials.set("cred-1", makeCredential({ name: "YubiKey bureau" }));

    const { credential } = await service.renameCredential(
      "user-1",
      "cred-1",
      "YubiKey maison",
    );

    expect(credential.name).toBe("YubiKey maison");
    expect(credentials.get("cred-1")?.name).toBe("YubiKey maison");
    expect(security.record).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "MFA_WEBAUTHN_RENAMED",
        userId: "user-1",
      }),
    );
  });

  it("trims the new name and keeps the old one if it was blank", async () => {
    const { service, credentials } = makeService();
    credentials.set("cred-1", makeCredential({ name: "YubiKey bureau" }));

    const { credential } = await service.renameCredential(
      "user-1",
      "cred-1",
      "   ",
    );

    expect(credential.name).toBe("YubiKey bureau");
  });

  it("refuses to rename another user's credential", async () => {
    const { service, credentials } = makeService();
    credentials.set(
      "cred-1",
      makeCredential({ userId: "someone-else", name: "Not yours" }),
    );

    await expect(
      service.renameCredential("user-1", "cred-1", "Mine now"),
    ).rejects.toThrow();
  });
});

describe("WebauthnService.setPasswordless", () => {
  it("refuses to enable passwordless with zero credentials", async () => {
    const { service } = makeService();

    await expect(
      service.setPasswordless("user-1", true, CURRENT_PASSWORD),
    ).rejects.toThrow();
  });

  it("enables passwordless once a credential exists", async () => {
    const { service, credentials, users } = makeService();
    credentials.set("cred-1", makeCredential());

    await service.setPasswordless("user-1", true, CURRENT_PASSWORD);

    expect(users.get("user-1")?.passwordlessEnabled).toBe(true);
  });
});

// Audit 2026-11-17, SEC-07: deleting the rows alone kept the other
// sessions live in the cache and their sockets open.
describe("WebauthnService — revoking the other sessions", () => {
  it("evicts them from the session cache and closes their sockets", async () => {
    const { service, sessionCache, events } = makeService();
    sessionCache.markLive("session-2");

    await service.setPasswordless("user-1", false, "session-1");

    expect(sessionCache.isKnownLive("session-2")).toBe(false);
    expect(events.disconnectSession).toHaveBeenCalledWith("session-2");
  });
});

describe("WebauthnService.passwordlessOptions", () => {
  function withLookup(
    user: { id: string; mfa: { passwordlessEnabled: boolean } } | null,
  ) {
    const ctx = makeService();
    (ctx.prisma.user as unknown as { findFirst: unknown }).findFirst = vi
      .fn()
      .mockResolvedValue(user);
    return ctx;
  }

  const allowed = async (
    service: WebauthnService,
    identifier: string,
  ): Promise<{ id: string; transports?: string[] }[]> => {
    const { generateAuthenticationOptions } =
      await import("@simplewebauthn/server");
    const generate = vi.mocked(generateAuthenticationOptions);
    generate.mockClear();
    await service.passwordlessOptions(identifier);
    return generate.mock.calls[0][0].allowCredentials as never;
  };

  it("lists the account's own keys when it signs in without a password", async () => {
    const { service, credentials, challenges } = withLookup({
      id: "user-1",
      mfa: { passwordlessEnabled: true },
    });
    credentials.set("cred-1", makeCredential());

    expect(await allowed(service, "alice")).toEqual([
      { id: "credential-id-1", transports: [] },
    ]);
    expect([...challenges.values()][0].userId).toBe("user-1");
  });

  it.each([
    ["an unknown identifier", null],
    [
      "an account without passwordless",
      { id: "user-1", mfa: { passwordlessEnabled: false } },
    ],
  ])("answers %s with stable decoys bound to no account", async (_, user) => {
    const { service, challenges } = withLookup(user);

    const first = await allowed(service, "Bob@example.com");
    const again = await allowed(service, " bob@example.com ");
    const other = await allowed(service, "carol@example.com");

    expect(first.length).toBeGreaterThan(0);

    for (const decoy of first) {
      expect(decoy.id).toMatch(/^[A-Za-z0-9_-]{22,86}$/);
      expect(decoy.transports?.length).toBeGreaterThan(0);
    }

    expect(again).toEqual(first);
    expect(other).not.toEqual(first);
    expect([...challenges.values()].every((c) => c.userId === null)).toBe(true);
  });

  it("fails a decoy challenge's assertion like a wrong key would", async () => {
    const { service, credentials } = withLookup(null);
    credentials.set("cred-1", makeCredential());
    const { webauthnChallengeId } = await service.passwordlessOptions("ghost");

    await expect(
      service.verifyLoginAssertion(webauthnChallengeId, {
        id: "credential-id-1",
      } as never),
    ).rejects.toMatchObject({ code: "auth.webauthn_verification_failed" });
  });
});
