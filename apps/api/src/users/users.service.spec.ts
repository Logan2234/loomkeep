import { ErrorCode } from "@loomkeep/shared/catalog";
import { AccountDeletionSummaryService } from "./account-deletion-summary.service";

import type { ConfigService } from "@nestjs/config";
import { Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { vi, type Mock } from "vitest";
import type { CsvExportService } from "../account/csv-export.service";
import type { DataExportService } from "../account/data-export.service";
import type { ApiKeysService } from "../api-keys/api-keys.service";
import { USER_DTO_INCLUDE } from "../auth/auth.service";
import { SessionCacheService } from "../auth/session-cache.service";
import { AppException } from "../common/app.exception";
import { sha256Hex } from "../common/crypto.util";
import type { HibpService } from "../common/hibp.service";
import type { EntitlementService } from "../entitlements/entitlement.service";
import type { EventsGateway } from "../events/events.gateway";
import type { XpService } from "../gamification/xp.service";
import type { MailService } from "../mail/mail.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { SecurityEventService } from "../security/security-event.service";
import type { ProfileService } from "../social/profile.service";
import { UsersService } from "./users.service";

// Only changePassword reads it; the other suites just satisfy the constructor.
let sessionCache = new SessionCacheService();

describe("UsersService — email change", () => {
  const userId = "user-1";
  let prisma: PrismaService;
  let mail: MailService;
  let service: UsersService;
  let passwordHash: string;

  beforeEach(async () => {
    passwordHash = await bcrypt.hash("correct-password", 4);
    prisma = {
      user: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        update: vi.fn(),
      },
      emailChangeRequest: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockResolvedValue({}),
        update: vi.fn().mockResolvedValue({}),
        findFirst: vi.fn(),
      },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;
    mail = {
      sendRequired: vi.fn(),
      send: vi.fn(),
    } as unknown as MailService;
    const security = {
      record: vi.fn().mockResolvedValue(new Date("2026-10-03T10:15:00Z")),
    };
    const dataExport = { buildExport: vi.fn() };
    const csvExport = { buildCsv: vi.fn() };
    service = new UsersService(
      prisma,
      mail,
      security as unknown as SecurityEventService,
      dataExport as unknown as DataExportService,
      csvExport as unknown as CsvExportService,
      {} as unknown as ConfigService,
      {
        isPasswordPwned: vi.fn().mockResolvedValue(false),
      } as unknown as HibpService,
      {
        hasPremium: vi.fn().mockResolvedValue(true),
      } as unknown as EntitlementService,
      { getProfile: vi.fn() } as unknown as ProfileService,
      { award: vi.fn() } as unknown as XpService,
      { emitToUser: vi.fn() } as unknown as EventsGateway,
      {
        reviewAfterPasswordChange: vi.fn().mockResolvedValue(0),
      } as unknown as ApiKeysService,
      sessionCache,
    );
  });

  describe("changeEmail", () => {
    it("rejects submitting the current email unchanged", async () => {
      (prisma.user.findUniqueOrThrow as Mock).mockResolvedValueOnce({
        id: userId,
        email: "current@example.com",
        passwordHash,
      });

      await expect(
        service.changeEmail(userId, { newEmail: "current@example.com" }),
      ).rejects.toBeInstanceOf(AppException);

      expect(prisma.emailChangeRequest.create).not.toHaveBeenCalled();
    });

    it("creates a pending request and emails the code, without touching User.email", async () => {
      (prisma.user.findUniqueOrThrow as Mock).mockResolvedValueOnce({
        id: userId,
        passwordHash,
        locale: "en",
      });
      (prisma.user.findUnique as Mock).mockResolvedValueOnce(null); // no email collision

      await service.changeEmail(userId, { newEmail: "new@example.com" });

      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.emailChangeRequest.deleteMany).toHaveBeenCalledWith({
        where: { userId },
      });
      expect(prisma.emailChangeRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId,
            newEmail: "new@example.com",
          }),
        }),
      );
      expect(mail.sendRequired).toHaveBeenCalledWith(
        "emailChangeCode",
        { email: "new@example.com", locale: "en" },
        expect.stringMatching(/^\d{6}$/),
      );
    });
  });

  describe("confirmEmailChange", () => {
    function pendingRequest(overrides: Partial<Record<string, unknown>> = {}) {
      return {
        id: "req-1",
        userId,
        newEmail: "new@example.com",
        codeHash: sha256Hex("123456"),
        attempts: 0,
        expiresAt: new Date(Date.now() + 60_000),
        ...overrides,
      };
    }

    it("answers a conflict when the address was taken since the request", async () => {
      (prisma.user.findUnique as Mock).mockResolvedValueOnce({
        id: userId,
        email: "old@example.com",
        locale: "fr",
        passwordHash,
      });
      (prisma.emailChangeRequest.findFirst as Mock).mockResolvedValueOnce(
        pendingRequest(),
      );
      // Someone registered new@example.com between the request and the code.
      (prisma.$transaction as Mock).mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
          code: "P2002",
          clientVersion: "test",
          meta: { target: ["email"] },
        }),
      );

      await expect(
        service.confirmEmailChange(userId, { code: "123456" }),
      ).rejects.toMatchObject({ code: ErrorCode.UserEmailAlreadyExists });
    });

    it("applies the new email and notifies both addresses on a correct code", async () => {
      (prisma.user.findUnique as Mock).mockResolvedValueOnce({
        id: userId,
        email: "old@example.com",
        locale: "fr",
        passwordHash,
      });
      (prisma.emailChangeRequest.findFirst as Mock).mockResolvedValueOnce(
        pendingRequest(),
      );
      (prisma.user.update as Mock).mockResolvedValueOnce({
        id: userId,
        email: "new@example.com",
        displayName: "Alice",
        username: "alice",
        birthDate: null,
        allowAdultContent: false,
        notifyEmail: false,
        notifyPush: false,
        emailVerified: false,
        role: "USER",
        enabledDomains: [],
        createdAt: new Date(),
      });

      await service.confirmEmailChange(userId, { code: "123456" });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: userId },
        include: USER_DTO_INCLUDE,
        data: { email: "new@example.com" },
      });
      expect(prisma.emailChangeRequest.deleteMany).toHaveBeenCalledWith({
        where: { userId },
      });
      const occurredAt = new Date("2026-10-03T10:15:00Z");
      expect(mail.send).toHaveBeenCalledWith(
        "emailChangedOld",
        { email: "old@example.com", locale: "fr" },
        "new@example.com",
        occurredAt,
      );
      expect(mail.send).toHaveBeenCalledWith(
        "emailChangedNew",
        { email: "new@example.com", locale: "fr" },
        "old@example.com",
        occurredAt,
      );
    });

    it("rejects a wrong code and increments attempts", async () => {
      (prisma.user.findUnique as Mock).mockResolvedValueOnce({
        id: userId,
        passwordHash,
      });
      (prisma.emailChangeRequest.findFirst as Mock).mockResolvedValueOnce(
        pendingRequest(),
      );

      await expect(
        service.confirmEmailChange(userId, { code: "000000" }),
      ).rejects.toBeInstanceOf(AppException);

      expect(prisma.emailChangeRequest.update).toHaveBeenCalledWith({
        where: { id: "req-1" },
        data: { attempts: { increment: 1 } },
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("deletes the request after the max number of failed attempts", async () => {
      (prisma.user.findUnique as Mock).mockResolvedValueOnce({
        id: userId,
        passwordHash,
      });
      (prisma.emailChangeRequest.findFirst as Mock).mockResolvedValueOnce(
        pendingRequest({ attempts: 4 }),
      );

      await expect(
        service.confirmEmailChange(userId, { code: "000000" }),
      ).rejects.toBeInstanceOf(AppException);

      expect(prisma.emailChangeRequest.deleteMany).toHaveBeenCalledWith({
        where: { userId },
      });
      expect(prisma.emailChangeRequest.update).not.toHaveBeenCalled();
    });

    it("rejects an expired code", async () => {
      (prisma.user.findUnique as Mock).mockResolvedValueOnce({
        id: userId,
        passwordHash,
      });
      (prisma.emailChangeRequest.findFirst as Mock).mockResolvedValueOnce(
        pendingRequest({ expiresAt: new Date(Date.now() - 1_000) }),
      );

      await expect(
        service.confirmEmailChange(userId, { code: "123456" }),
      ).rejects.toBeInstanceOf(AppException);

      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });
});

describe("UsersService — home layout", () => {
  const userId = "user-1";
  let prisma: PrismaService;
  let service: UsersService;

  beforeEach(() => {
    prisma = {
      user: {
        update: vi.fn().mockImplementation(({ data }) => ({
          id: userId,
          email: "user-1@example.com",
          createdAt: new Date(),
          preferences: {
            homeLayout: data.preferences.upsert.update.homeLayout,
          },
        })),
      },
    } as unknown as PrismaService;
    service = new UsersService(
      prisma,
      {} as unknown as MailService,
      {} as unknown as SecurityEventService,
      {} as unknown as DataExportService,
      {} as unknown as CsvExportService,
      {} as unknown as ConfigService,
      {} as unknown as HibpService,
      {} as unknown as EntitlementService,
      {} as unknown as ProfileService,
      {} as unknown as XpService,
      {} as unknown as EventsGateway,
      {
        reviewAfterPasswordChange: vi.fn().mockResolvedValue(0),
      } as unknown as ApiKeysService,
      sessionCache,
    );
  });

  it("slides a widget overflowing the grid back inside and drops a repeated id", async () => {
    const dto = await service.setHomeLayout(userId, {
      widgets: [
        { id: "a", type: "toWatch", x: 8, y: 0, w: 6, h: 5 },
        { id: "a", type: "thisWeek", x: 0, y: 5, w: 3, h: 4 },
        { id: "b", type: "myLists", x: 0, y: 5, w: 4, h: 4 },
      ],
    });

    expect(dto.homeLayout).toEqual({
      widgets: [
        { id: "a", type: "toWatch", x: 6, y: 0, w: 6, h: 5 },
        { id: "b", type: "myLists", x: 0, y: 5, w: 4, h: 4 },
      ],
    });
  });

  it("clears the stored grid back to the default one", async () => {
    await service.resetHomeLayout(userId);

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        preferences: {
          upsert: {
            create: { homeLayout: Prisma.DbNull },
            update: { homeLayout: Prisma.DbNull },
          },
        },
      },
    });
  });

  it("keeps the phone home in order and drops a repeated id", async () => {
    const homePhoneLayout = {
      widgets: [
        { id: "a", type: "gamesPlaying", config: { display: "rows" } },
        { id: "b", type: "toWatch" },
      ],
    };
    await service.setHomePhoneLayout(userId, {
      widgets: [
        { id: "a", type: "gamesPlaying", config: { display: "rows" } },
        { id: "a", type: "thisWeek" },
        { id: "b", type: "toWatch" },
      ],
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        preferences: {
          upsert: {
            create: { homePhoneLayout },
            update: { homePhoneLayout },
          },
        },
      },
    });
  });

  it("clears the phone home back to its default, leaving the grid", async () => {
    await service.resetHomePhoneLayout(userId);

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: userId },
      include: USER_DTO_INCLUDE,
      data: {
        preferences: {
          upsert: {
            create: { homePhoneLayout: Prisma.DbNull },
            update: { homePhoneLayout: Prisma.DbNull },
          },
        },
      },
    });
  });
});

describe("UsersService — updateMe newsletter opt-in timestamp", () => {
  const userId = "user-1";
  let prisma: PrismaService;
  let service: UsersService;

  function makeService(currentNotifyNewsletter: boolean) {
    prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          birthDate: null,
          preferences: {
            allowAdultContent: false,
            notifyNewsletter: currentNotifyNewsletter,
          },
        }),
        update: vi.fn().mockResolvedValue({
          id: userId,
          email: "alice@example.com",
          username: "alice",
          displayName: "Alice",
          birthDate: null,
          allowAdultContent: false,
          notifyEmail: false,
          notifyPush: false,
          emailVerified: false,
          role: "USER",
          enabledDomains: ["MEDIA"],
          createdAt: new Date(),
        }),
      },
    } as unknown as PrismaService;
    service = new UsersService(
      prisma,
      {} as unknown as MailService,
      {
        record: vi.fn().mockResolvedValue(new Date("2026-10-03T10:15:00Z")),
      } as unknown as SecurityEventService,
      {} as unknown as DataExportService,
      {} as unknown as CsvExportService,
      {} as unknown as ConfigService,
      {
        isPasswordPwned: vi.fn().mockResolvedValue(false),
      } as unknown as HibpService,
      {
        hasPremium: vi.fn().mockResolvedValue(true),
      } as unknown as EntitlementService,
      { getProfile: vi.fn() } as unknown as ProfileService,
      { award: vi.fn() } as unknown as XpService,
      { emitToUser: vi.fn() } as unknown as EventsGateway,
      {
        reviewAfterPasswordChange: vi.fn().mockResolvedValue(0),
      } as unknown as ApiKeysService,
      sessionCache,
    );
  }

  it("stamps the newsletter opt-in on the false → true transition", async () => {
    makeService(false);

    await service.updateMe(userId, { notifyNewsletter: true });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          consent: {
            upsert: {
              create: { newsletterOptInAt: expect.any(Date) },
              update: { newsletterOptInAt: expect.any(Date) },
            },
          },
          // Links from the emails received before this consent stop working.
          urlTokens: {
            upsert: {
              create: {},
              update: { newsletterUnsubscribeToken: null },
            },
          },
        }),
      }),
    );
  });

  it("leaves the newsletter opt-in untouched when already opted in", async () => {
    makeService(true);

    await service.updateMe(userId, { notifyNewsletter: true });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ consent: undefined }),
      }),
    );
  });

  // The withdrawal of consent went undated (audit 2026-11-17, LEG-09).
  it("dates the opt-out, leaving the opt-in as it was", async () => {
    makeService(true);

    await service.updateMe(userId, { notifyNewsletter: false });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          consent: {
            upsert: {
              create: { newsletterOptOutAt: expect.any(Date) },
              update: { newsletterOptOutAt: expect.any(Date) },
            },
          },
        }),
      }),
    );
  });
});

describe("UsersService — uploadAvatar", () => {
  const userId = "user-1";
  let prisma: PrismaService;
  let service: UsersService;
  let events: EventsGateway;

  const PNG_MAGIC = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  // A real 1x1 PNG, not just the magic bytes: uploads are decoded and
  // re-encoded now (see reencodeAvatar), so a bare header is rejected —
  // which is the point of that change.
  const PNG_1X1 = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );

  function updatedUser() {
    return {
      id: userId,
      email: "alice@example.com",
      username: "alice",
      displayName: "Alice",
      birthDate: null,
      allowAdultContent: false,
      notifyEmail: false,
      notifyPush: false,
      emailVerified: false,
      role: "USER",
      enabledDomains: ["MEDIA"],
      createdAt: new Date(),
      avatarUpdatedAt: new Date(),
    };
  }

  beforeEach(() => {
    prisma = {
      user: { update: vi.fn() },
    } as unknown as PrismaService;
    events = { emitToUser: vi.fn() } as unknown as EventsGateway;
    service = new UsersService(
      prisma,
      {} as unknown as MailService,
      {
        record: vi.fn().mockResolvedValue(new Date("2026-10-03T10:15:00Z")),
      } as unknown as SecurityEventService,
      {} as unknown as DataExportService,
      {} as unknown as CsvExportService,
      {} as unknown as ConfigService,
      {
        isPasswordPwned: vi.fn().mockResolvedValue(false),
      } as unknown as HibpService,
      {
        hasPremium: vi.fn().mockResolvedValue(true),
      } as unknown as EntitlementService,
      { getProfile: vi.fn() } as unknown as ProfileService,
      { award: vi.fn() } as unknown as XpService,
      events,
      {
        reviewAfterPasswordChange: vi.fn().mockResolvedValue(0),
      } as unknown as ApiKeysService,
      sessionCache,
    );
  });

  it("stores a valid PNG upload as WebP and cache-busts avatarUrl", async () => {
    (prisma.user.update as Mock).mockResolvedValueOnce(updatedUser());

    const dto = await service.uploadAvatar(userId, {
      mimeType: "image/png",
      data: PNG_1X1.toString("base64"),
    });

    const { data } = (prisma.user.update as Mock).mock.calls[0][0];
    // Stored as the re-encoder's own output, never the uploaded bytes.
    const stored = data.avatarImage.upsert.create;
    expect(stored.mimeType).toBe("image/webp");
    expect(Buffer.from(stored.data).equals(PNG_1X1)).toBe(false);
    expect(dto.avatarUrl).toContain(`/users/${userId}/avatar`);
  });

  it("pushes onboarding-updated once the profile is complete (avatar set, bio already present)", async () => {
    (prisma.user.update as Mock).mockResolvedValueOnce({
      ...updatedUser(),
      bio: "Ciné, jeux, romans noirs.",
    });

    await service.uploadAvatar(userId, {
      mimeType: "image/png",
      data: PNG_1X1.toString("base64"),
    });

    expect(events.emitToUser).toHaveBeenCalledWith(
      userId,
      "onboarding-updated",
    );
  });

  it("pushes nothing when the avatar is set but bio is still empty", async () => {
    (prisma.user.update as Mock).mockResolvedValueOnce({
      ...updatedUser(),
      bio: null,
    });

    await service.uploadAvatar(userId, {
      mimeType: "image/png",
      data: PNG_1X1.toString("base64"),
    });

    expect(events.emitToUser).not.toHaveBeenCalled();
  });

  it("rejects a header glued onto something that isn't an image", async () => {
    // Passes the magic-byte check, fails the decode — the polyglot case.
    await expect(
      service.uploadAvatar(userId, {
        mimeType: "image/png",
        data: Buffer.concat([
          PNG_MAGIC,
          Buffer.from("<script>alert(1)</script>"),
        ]).toString("base64"),
      }),
    ).rejects.toThrow(AppException);
  });

  it("rejects a payload whose bytes don't match the declared mime type", async () => {
    await expect(
      service.uploadAvatar(userId, {
        mimeType: "image/png",
        data: Buffer.from("not an image").toString("base64"),
      }),
    ).rejects.toBeInstanceOf(AppException);
    await expect(
      service.uploadAvatar(userId, {
        mimeType: "image/png",
        data: Buffer.from("not an image").toString("base64"),
      }),
    ).rejects.toMatchObject({ code: ErrorCode.UserAvatarInvalidType });

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects an oversized decoded payload", async () => {
    const huge = Buffer.concat([PNG_MAGIC, Buffer.alloc(3 * 1024 * 1024)]);

    await expect(
      service.uploadAvatar(userId, {
        mimeType: "image/png",
        data: huge.toString("base64"),
      }),
    ).rejects.toMatchObject({ code: ErrorCode.UserAvatarTooLarge });

    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});

describe("UsersService — changePassword", () => {
  let disconnectSession: Mock;
  const userId = "user-1";
  let prisma: PrismaService;
  let mail: MailService;
  let hibp: HibpService;
  let service: UsersService;
  let passwordHash: string;

  beforeEach(async () => {
    passwordHash = await bcrypt.hash("correct-password", 4);
    prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: userId,
          email: "alice@example.com",
          locale: "fr",
          passwordHash,
        }),
        update: vi.fn(),
      },
      refreshToken: {
        findMany: vi.fn().mockResolvedValue([{ id: "session-a" }]),
        deleteMany: vi.fn(),
      },
      $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;
    sessionCache = new SessionCacheService();
    disconnectSession = vi.fn();
    mail = { send: vi.fn() } as unknown as MailService;
    hibp = {
      isPasswordPwned: vi.fn().mockResolvedValue(false),
    } as unknown as HibpService;
    service = new UsersService(
      prisma,
      mail,
      {
        record: vi.fn().mockResolvedValue(new Date("2026-10-03T10:15:00Z")),
      } as unknown as SecurityEventService,
      {} as unknown as DataExportService,
      {} as unknown as CsvExportService,
      {} as unknown as ConfigService,
      hibp,
      {
        hasPremium: vi.fn().mockResolvedValue(true),
      } as unknown as EntitlementService,
      { getProfile: vi.fn() } as unknown as ProfileService,
      { award: vi.fn() } as unknown as XpService,
      { emitToUser: vi.fn(), disconnectSession } as unknown as EventsGateway,
      {
        reviewAfterPasswordChange: vi.fn().mockResolvedValue(0),
      } as unknown as ApiKeysService,
      sessionCache,
    );
  });

  it("rejects an incorrect current password without checking HIBP", async () => {
    await expect(
      service.changePassword(userId, {
        currentPassword: "wrong",
        newPassword: "Brand-new-pass1",
      }),
    ).rejects.toBeInstanceOf(AppException);

    expect(hibp.isPasswordPwned).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a new password identical to the current one without checking HIBP", async () => {
    await expect(
      service.changePassword(userId, {
        currentPassword: "correct-password",
        newPassword: "correct-password",
      }),
    ).rejects.toBeInstanceOf(AppException);

    expect(hibp.isPasswordPwned).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a new password that has appeared in a known data breach", async () => {
    (hibp.isPasswordPwned as Mock).mockResolvedValue(true);

    await expect(
      service.changePassword(userId, {
        currentPassword: "correct-password",
        newPassword: "Brand-new-pass1",
      }),
    ).rejects.toBeInstanceOf(AppException);

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  // Deleting the rows alone left a stolen access token accepted until the
  // session cache expired, and the socket open (audit 2026-11-17, SEC-07).
  it("cuts every session off at once: cache evicted, socket closed", async () => {
    sessionCache.markLive("session-a");

    await service.changePassword(userId, {
      currentPassword: "correct-password",
      newPassword: "Brand-new-pass1",
    });

    expect(sessionCache.isKnownLive("session-a")).toBe(false);
    expect(disconnectSession).toHaveBeenCalledWith("session-a");
  });

  it("updates the password, revokes every session and notifies the user", async () => {
    await service.changePassword(userId, {
      currentPassword: "correct-password",
      newPassword: "Brand-new-pass1",
    });

    const updateArgs = (prisma.user.update as Mock).mock.calls[0][0];
    expect(updateArgs.where).toEqual({ id: userId });
    expect(
      await bcrypt.compare("Brand-new-pass1", updateArgs.data.passwordHash),
    ).toBe(true);
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { userId },
    });
    expect(mail.send).toHaveBeenCalledWith(
      "passwordChanged",
      {
        email: "alice@example.com",
        locale: "fr",
      },
      0,
      new Date("2026-10-03T10:15:00Z"),
    );
  });
});

describe("UsersService — deletionSummary", () => {
  const userId = "user-1";
  let prisma: PrismaService;
  let deletionSummaries: AccountDeletionSummaryService;

  beforeEach(() => {
    prisma = {
      refreshToken: { count: vi.fn().mockResolvedValue(0) },
      mediaEntry: { count: vi.fn().mockResolvedValue(0) },
      episodeWatch: { count: vi.fn().mockResolvedValue(0) },
      movieReplay: { count: vi.fn().mockResolvedValue(0) },
      seriesRewatch: { count: vi.fn().mockResolvedValue(0) },
      gameEntry: { count: vi.fn().mockResolvedValue(0) },
      gamePlaythrough: { count: vi.fn().mockResolvedValue(0) },
      gameSession: { count: vi.fn().mockResolvedValue(0) },
      bookEntry: { count: vi.fn().mockResolvedValue(0) },
      bookReading: { count: vi.fn().mockResolvedValue(0) },
      bookSession: { count: vi.fn().mockResolvedValue(0) },
      readingGoal: { count: vi.fn().mockResolvedValue(0) },
      sessionTimer: { count: vi.fn().mockResolvedValue(0) },
      musicEntry: { count: vi.fn().mockResolvedValue(0) },
      musicRelisten: { count: vi.fn().mockResolvedValue(0) },
      podcastEntry: { count: vi.fn().mockResolvedValue(0) },
      podcastListen: { count: vi.fn().mockResolvedValue(0) },
      listMember: { count: vi.fn().mockResolvedValue(0) },
      listNotificationMute: { count: vi.fn().mockResolvedValue(0) },
      follow: { count: vi.fn().mockResolvedValue(0) },
      block: { count: vi.fn().mockResolvedValue(0) },
      reviewVote: { count: vi.fn().mockResolvedValue(0) },
      commentReaction: { count: vi.fn().mockResolvedValue(0) },
      activityReaction: { count: vi.fn().mockResolvedValue(0) },
      notification: { count: vi.fn().mockResolvedValue(0) },
      activityEvent: { count: vi.fn().mockResolvedValue(0) },
      userAchievement: { count: vi.fn().mockResolvedValue(0) },
      savedView: { count: vi.fn().mockResolvedValue(0) },
      visibilitySetting: { count: vi.fn().mockResolvedValue(0) },
      userDevice: { count: vi.fn().mockResolvedValue(0) },
      apiKey: { count: vi.fn().mockResolvedValue(0) },
      webauthnCredential: { count: vi.fn().mockResolvedValue(0) },
      mfaRecoveryCode: { count: vi.fn().mockResolvedValue(0) },
      pushSubscription: { count: vi.fn().mockResolvedValue(0) },
      emailChangeRequest: { count: vi.fn().mockResolvedValue(0) },
      userToken: { count: vi.fn().mockResolvedValue(0) },
      userEntitlement: { count: vi.fn().mockResolvedValue(0) },
      subscription: { count: vi.fn().mockResolvedValue(0) },
      review: { count: vi.fn().mockResolvedValue(0) },
      reviewRevision: { count: vi.fn().mockResolvedValue(0) },
      comment: { count: vi.fn().mockResolvedValue(0) },
      listItem: { count: vi.fn().mockResolvedValue(0) },
      report: { count: vi.fn().mockResolvedValue(0) },
      importRun: { count: vi.fn().mockResolvedValue(0) },
      securityEvent: { count: vi.fn().mockResolvedValue(0) },
      moderationDecision: { count: vi.fn().mockResolvedValue(0) },
      userMfa: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ totpEnabled: false, emailEnabled: false }),
      },
      list: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaService;
    deletionSummaries = new AccountDeletionSummaryService(prisma);
  });

  it("returns every category, even at zero, split by what happens to it", async () => {
    const summary = await deletionSummaries.deletionSummary(userId);

    expect(summary.deleted.map((r) => r.category)).toEqual([
      "LIBRARY",
      "EPISODE_WATCHES",
      "MOVIE_REWATCHES",
      "GAMES",
      "GAME_PLAYTHROUGHS",
      "GAME_SESSIONS",
      "BOOKS",
      "BOOK_READINGS",
      "BOOK_SESSIONS",
      "READING_GOALS",
      "SESSION_TIMER",
      "MUSIC",
      "MUSIC_RELISTENS",
      "PODCASTS",
      "PODCAST_LISTENS",
      "LISTS",
      "LIST_MEMBERSHIPS",
      "LIST_MUTES",
      "FOLLOWS",
      "BLOCKS",
      "REACTIONS",
      "NOTIFICATIONS",
      "ACTIVITY",
      "PROGRESSION",
      "SAVED_VIEWS",
      "VISIBILITY_SETTINGS",
      "DEVICES",
      "API_KEYS",
      "PASSKEYS",
      "TWO_FACTOR",
      "PUSH_SUBSCRIPTIONS",
      "PENDING_REQUESTS",
      "PREMIUM",
      // Readable by their author only: dropped, not detached (LEG-02).
      "REVIEW_REVISIONS",
    ]);
    expect(summary.anonymized.map((r) => r.category)).toEqual([
      "REVIEWS",
      "COMMENTS",
      "LIST_ITEMS_ADDED",
      "REPORTS",
      "IMPORTS",
    ]);
    expect(summary.kept.map((r) => r.category)).toEqual([
      "SECURITY_EVENTS",
      "MODERATION_DECISIONS",
      "REMOVED_CONTENT_COPIES",
    ]);
    expect(summary.transferredLists).toEqual([]);
    expect(
      [...summary.deleted, ...summary.anonymized, ...summary.kept].every(
        (r) => r.count === 0,
      ),
    ).toBe(true);
  });

  it("counts each second factor and each recovery code", async () => {
    (prisma.userMfa.findUnique as Mock).mockResolvedValueOnce({
      totpEnabled: true,
      emailEnabled: false,
    });
    (prisma.mfaRecoveryCode.count as Mock).mockResolvedValueOnce(8);

    const summary = await deletionSummaries.deletionSummary(userId);

    expect(
      summary.deleted.find((r) => r.category === "TWO_FACTOR")?.count,
    ).toBe(9);
  });

  it("names the editor each shared list passes to", async () => {
    (prisma.list.findMany as Mock).mockResolvedValueOnce([
      {
        title: "À voir ensemble",
        members: [{ user: { displayName: "Camille" } }],
      },
    ]);

    const summary = await deletionSummaries.deletionSummary(userId);

    expect(summary.transferredLists).toEqual([
      { title: "À voir ensemble", newOwner: "Camille" },
    ]);
  });
});

describe("UsersService.getMyEntitlement", () => {
  const userId = "user-1";

  function makeService(hasPremium: boolean) {
    const entitlements = {
      hasPremium: vi.fn().mockResolvedValue(hasPremium),
    } as unknown as EntitlementService;
    return new UsersService(
      {} as unknown as PrismaService,
      {} as unknown as MailService,
      {
        record: vi.fn().mockResolvedValue(new Date("2026-10-03T10:15:00Z")),
      } as unknown as SecurityEventService,
      {} as unknown as DataExportService,
      {} as unknown as CsvExportService,
      {} as unknown as ConfigService,
      { isPasswordPwned: vi.fn() } as unknown as HibpService,
      entitlements,
      { getProfile: vi.fn() } as unknown as ProfileService,
      { award: vi.fn() } as unknown as XpService,
      { emitToUser: vi.fn() } as unknown as EventsGateway,
      {
        reviewAfterPasswordChange: vi.fn().mockResolvedValue(0),
      } as unknown as ApiKeysService,
      sessionCache,
    );
  }

  it("returns the user's real plan, not the premium-features-gated effective status", async () => {
    const service = makeService(false);
    await expect(service.getMyEntitlement(userId)).resolves.toEqual({
      isPremium: false,
    });
  });
});

describe("UsersService — setAcquisitionSource", () => {
  const userId = "user-1";
  let createMany: Mock;
  let updateMany: Mock;

  // By default the onboarding row already exists, so createMany skips it.
  function makeService(env: Record<string, string>) {
    createMany = vi.fn().mockResolvedValue({ count: 0 });
    updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const service = new UsersService(
      {
        userOnboarding: { createMany, updateMany },
      } as unknown as PrismaService,
      {} as unknown as MailService,
      {} as unknown as SecurityEventService,
      {} as unknown as DataExportService,
      {} as unknown as CsvExportService,
      { get: (key: string) => env[key] } as unknown as ConfigService,
      {} as unknown as HibpService,
      {} as unknown as EntitlementService,
      {} as unknown as ProfileService,
      {} as unknown as XpService,
      {} as unknown as EventsGateway,
      {} as unknown as ApiKeysService,
      sessionCache,
    );
    vi.spyOn(service, "getMe").mockResolvedValue({} as never);
    return service;
  }

  const HOSTED = { WEB_ORIGIN: "https://loomkeep.app" };

  it("writes the answer only while none is stored", async () => {
    const service = makeService(HOSTED);

    await service.setAcquisitionSource(userId, { source: "REDDIT" });

    expect(updateMany).toHaveBeenCalledWith({
      where: { userId, acquisitionSource: null },
      data: { acquisitionSource: "REDDIT", acquisitionSourceOther: null },
    });
  });

  it("creates the onboarding row with the answer when there is none", async () => {
    const service = makeService(HOSTED);
    createMany.mockResolvedValueOnce({ count: 1 });

    await service.setAcquisitionSource(userId, { source: "REDDIT" });

    expect(createMany).toHaveBeenCalledWith({
      data: [
        { userId, acquisitionSource: "REDDIT", acquisitionSourceOther: null },
      ],
      skipDuplicates: true,
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("never replaces an existing answer", async () => {
    const service = makeService(HOSTED);
    updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.setAcquisitionSource(userId, { source: "FRIEND" }),
    ).rejects.toMatchObject({
      code: ErrorCode.UserAcquisitionSourceAlreadySet,
    });
  });

  it("keeps the trimmed free text with OTHER, null when blank", async () => {
    const service = makeService(HOSTED);

    await service.setAcquisitionSource(userId, {
      source: "OTHER",
      other: "  A podcast ",
    });
    await service.setAcquisitionSource(userId, { source: "OTHER", other: " " });

    expect(updateMany.mock.calls.map(([arg]) => arg.data)).toEqual([
      { acquisitionSource: "OTHER", acquisitionSourceOther: "A podcast" },
      { acquisitionSource: "OTHER", acquisitionSourceOther: null },
    ]);
  });

  it("refuses free text with any source but OTHER", async () => {
    const service = makeService(HOSTED);

    await expect(
      service.setAcquisitionSource(userId, { source: "REDDIT", other: "hi" }),
    ).rejects.toMatchObject({ code: ErrorCode.ValidationFailed });
    expect(createMany).not.toHaveBeenCalled();
  });

  it("refuses on a self-host, which doesn't ask", async () => {
    const service = makeService({
      WEB_ORIGIN: "https://media.example.org",
    });

    await expect(
      service.setAcquisitionSource(userId, { source: "REDDIT" }),
    ).rejects.toMatchObject({ code: ErrorCode.UserAcquisitionSourceDisabled });
    expect(createMany).not.toHaveBeenCalled();
  });
});

// One full export an hour, counted here rather than by the route's throttle:
// the throttle ran before the re-auth check, so the refused first call used
// up the hour and the confirmed retry got a 429 (audit 2026-11-17, SEC-20).
describe("UsersService.exportData", () => {
  const HOUR = 60 * 60 * 1000;

  function makeService() {
    const buildExport = vi.fn().mockResolvedValue({ user: {} });
    const service = new UsersService(
      {} as unknown as PrismaService,
      {} as unknown as MailService,
      {} as unknown as SecurityEventService,
      { buildExport } as unknown as DataExportService,
      {} as unknown as CsvExportService,
      {} as unknown as ConfigService,
      {} as unknown as HibpService,
      {} as unknown as EntitlementService,
      {} as unknown as ProfileService,
      {} as unknown as XpService,
      {} as unknown as EventsGateway,
      {} as unknown as ApiKeysService,
      sessionCache,
    );
    return { service, buildExport };
  }

  it("builds one export an hour per account", async () => {
    const { service, buildExport } = makeService();
    const now = Date.UTC(2026, 10, 24, 10);

    await service.exportData("u1", now);
    await expect(
      service.exportData("u1", now + HOUR / 2),
    ).rejects.toMatchObject({ code: "users.export_too_soon" });
    await service.exportData("u2", now + HOUR / 2);
    await service.exportData("u1", now + HOUR);

    expect(buildExport).toHaveBeenCalledTimes(3);
  });

  it("lets a failed export be tried again at once", async () => {
    const { service, buildExport } = makeService();
    buildExport.mockRejectedValueOnce(new Error("db hiccup"));

    await expect(service.exportData("u1", 0)).rejects.toThrow("db hiccup");
    await expect(service.exportData("u1", 1000)).resolves.toEqual({ user: {} });
  });
});

describe("UsersService.getWidgetToken", () => {
  function serviceFor(user: {
    email: string;
    emailVerified: boolean;
  }): UsersService {
    const prisma = {
      user: {
        findUniqueOrThrow: vi
          .fn()
          .mockResolvedValue({ displayName: "Léa", ...user }),
      },
    };
    const config = { getOrThrow: () => "widget-secret" };
    const unused = {} as never;
    return new UsersService(
      prisma as unknown as PrismaService,
      unused,
      unused,
      unused,
      unused,
      config as unknown as ConfigService,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
    );
  }

  it("signs the account's current address", async () => {
    const service = serviceFor({
      email: "lea@example.com",
      emailVerified: true,
    });

    const { ssoToken } = await service.getWidgetToken("user-1");

    const [, body] = ssoToken.split(".");
    expect(JSON.parse(Buffer.from(body, "base64url").toString())).toMatchObject(
      { sub: "user-1", email: "lea@example.com", name: "Léa" },
    );
  });

  // Quackback trusts the address: signing an unproven one would let anyone
  // register with someone else's and act as them on the board.
  it("refuses to vouch for an address never proven", async () => {
    const service = serviceFor({
      email: "someone@example.com",
      emailVerified: false,
    });

    await expect(service.getWidgetToken("user-1")).rejects.toMatchObject({
      code: ErrorCode.UserEmailNotVerified,
    });
  });
});
