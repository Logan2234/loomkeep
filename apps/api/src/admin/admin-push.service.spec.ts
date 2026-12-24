import { vi, type Mock } from "vitest";
import { AppException } from "../common/app.exception";
import type { PushService } from "../notifications/push.service";
import type { PrismaService } from "../prisma/prisma.service";
import { AdminPushService } from "./admin-push.service";

function makeService() {
  const push = {
    listSubscriptions: vi.fn().mockResolvedValue([]),
    sendToUserDetailed: vi.fn().mockResolvedValue([]),
  } as unknown as PushService;
  const prisma = {
    user: { findUnique: vi.fn() },
    mediaItem: { findFirst: vi.fn().mockResolvedValue(null) },
    pushSubscription: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;

  const service = new AdminPushService(push, prisma);
  return { service, push, prisma };
}

describe("AdminPushService.sendTest", () => {
  it("throws NotFoundException when no account matches the email", async () => {
    const { service, prisma, push } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue(null);

    await expect(
      service.sendTest({ email: "nobody@example.com" }),
    ).rejects.toThrow(AppException);
    expect(push.sendToUserDetailed).not.toHaveBeenCalled();
  });

  it("sends to the matching account's devices", async () => {
    const { service, prisma, push } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue({ id: "user-1" });

    await service.sendTest({ email: "alice@example.com" });

    expect(push.sendToUserDetailed).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({
        title: expect.any(String),
        url: "/app",
      }),
    );
  });

  it("sends an alert's sample in the recipient's language, ignoring a custom text", async () => {
    const { service, prisma, push } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue({
      id: "user-1",
      locale: "fr",
    });

    await service.sendTest({
      email: "alice@example.com",
      type: "FOLLOW_REQUEST",
      title: "ignored",
    });

    expect(push.sendToUserDetailed).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({
        title: "Alice",
        body: "souhaite te suivre",
        group: "activity",
        actions: [
          expect.objectContaining({ action: "test", label: "Accepter" }),
          expect.objectContaining({ action: "test", label: "Refuser" }),
        ],
      }),
    );
  });

  it("uses the recipient's language for the default test message", async () => {
    const { service, prisma, push } = makeService();
    (prisma.user.findUnique as Mock).mockResolvedValue({
      id: "user-1",
      locale: "en",
    });

    await service.sendTest({ email: "alice@example.com" });

    expect(push.sendToUserDetailed).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({
        body: "This is a test notification sent from the admin panel.",
      }),
    );
  });
});

describe("AdminPushService.broadcast", () => {
  it("sends to every distinct subscribed account and aggregates the outcome", async () => {
    const { service, prisma, push } = makeService();
    (prisma.pushSubscription.findMany as Mock).mockResolvedValue([
      { userId: "user-1", user: { locale: "fr" } },
      { userId: "user-2", user: { locale: "en" } },
    ]);
    (push.sendToUserDetailed as Mock)
      .mockResolvedValueOnce([{ userAgent: "a", ok: true }])
      .mockResolvedValueOnce([
        { userAgent: "b", ok: true },
        { userAgent: "c", ok: false, error: "HTTP 410" },
      ]);

    const result = await service.broadcast({});

    expect(push.sendToUserDetailed).toHaveBeenCalledTimes(2);
    expect(push.sendToUserDetailed).toHaveBeenNthCalledWith(
      1,
      "user-1",
      expect.objectContaining({
        url: "/app",
        body: "Message envoyé à tous les comptes depuis le panel admin.",
      }),
    );
    expect(push.sendToUserDetailed).toHaveBeenNthCalledWith(
      2,
      "user-2",
      expect.objectContaining({
        url: "/app",
        body: "Message sent to all accounts from the admin panel.",
      }),
    );
    expect(result).toEqual({
      accountCount: 2,
      deviceCount: 3,
      successCount: 2,
      failureCount: 1,
    });
  });

  it("keeps custom broadcast copy unchanged for every recipient", async () => {
    const { service, prisma, push } = makeService();
    (prisma.pushSubscription.findMany as Mock).mockResolvedValue([
      { userId: "user-1", user: { locale: "fr" } },
      { userId: "user-2", user: { locale: "en" } },
    ]);

    await service.broadcast({ title: "Custom", body: "Same text" });

    expect(push.sendToUserDetailed).toHaveBeenCalledTimes(2);

    for (const [, payload] of (push.sendToUserDetailed as Mock).mock.calls) {
      expect(payload).toEqual(
        expect.objectContaining({ title: "Custom", body: "Same text" }),
      );
    }
  });

  // Every subscribed account was sent to at once, saturating the database
  // pool and the event loop of the whole instance, and one account whose
  // send threw failed the whole broadcast (audit 2026-11-17, PRF-07).
  it("sends to at most 20 accounts at a time", async () => {
    const { service, prisma, push } = makeService();
    (prisma.pushSubscription.findMany as Mock).mockResolvedValue(
      Array.from({ length: 50 }, (_, i) => ({
        userId: `user-${i}`,
        user: { locale: "en" },
      })),
    );
    let inFlight = 0;
    let peak = 0;
    (push.sendToUserDetailed as Mock).mockImplementation(async () => {
      peak = Math.max(peak, ++inFlight);
      await new Promise((resolve) => setImmediate(resolve));
      inFlight--;
      return [{ userAgent: "a", ok: true }];
    });

    const result = await service.broadcast({});

    expect(peak).toBe(20);
    expect(result.successCount).toBe(50);
  });

  it("counts an account whose send threw as a failure and goes on", async () => {
    const { service, prisma, push } = makeService();
    (prisma.pushSubscription.findMany as Mock).mockResolvedValue([
      { userId: "user-1", user: { locale: "en" } },
      { userId: "user-2", user: { locale: "en" } },
    ]);
    (push.sendToUserDetailed as Mock)
      .mockRejectedValueOnce(new Error("db down"))
      .mockResolvedValueOnce([{ userAgent: "a", ok: true }]);

    const result = await service.broadcast({});

    expect(result).toMatchObject({ successCount: 1, failureCount: 1 });
  });
});
