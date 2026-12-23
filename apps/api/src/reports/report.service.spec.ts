import { Prisma } from "@prisma/client";
import { type Mock, vi } from "vitest";
import { AppException } from "../common/app.exception";
import { DEFAULT_PAGE_SIZE, parsePageQuery } from "../common/pagination.util";
import type { EventsGateway } from "../events/events.gateway";
import type { JobRunService } from "../jobs/job-run.service";
import type { MailService } from "../mail/mail.service";
import { AdminAlertService } from "../notifications/admin-alert.service";
import type { NotificationService } from "../notifications/notification.service";
import type { PushService } from "../notifications/push.service";
import type { PrismaService } from "../prisma/prisma.service";
import { ReportService } from "./report.service";

function make(
  overrides: Partial<Record<string, Partial<Record<string, Mock>>>> = {},
) {
  const prisma = {
    $transaction: vi.fn(async (action: (tx: unknown) => Promise<unknown>) =>
      action(prisma),
    ),
    report: {
      create: vi.fn(),
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      groupBy: vi.fn().mockResolvedValue([]),
      ...overrides.report,
    },
    comment: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.comment,
    },
    review: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.review,
    },
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.user,
    },
    list: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.list,
    },
    message: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      ...overrides.message,
    },
    mediaItem: { findMany: vi.fn().mockResolvedValue([]) },
    gameItem: { findMany: vi.fn().mockResolvedValue([]) },
    bookItem: { findMany: vi.fn().mockResolvedValue([]) },
    musicItem: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaService;
  const mail = {
    sendReportsDigest: vi.fn(),
  } as unknown as MailService;
  const jobRuns = {
    record: vi.fn((_key, fn) => fn()),
  } as unknown as JobRunService;
  const notifications = {
    create: vi.fn(),
    createInTransaction: vi.fn().mockResolvedValue(true),
    publishCreated: vi.fn(),
  } as unknown as NotificationService;
  const events = {
    emitReportsCount: vi.fn(),
    ...overrides.events,
  } as unknown as EventsGateway;

  return {
    svc: new ReportService(
      prisma,
      mail,
      jobRuns,
      notifications,
      events,
      new AdminAlertService(prisma, {
        sendToUser: vi.fn(),
      } as unknown as PushService),
    ),
    prisma,
    mail,
    notifications,
    events,
  };
}

describe("ReportService.create", () => {
  it("rejects a missing or deleted comment", async () => {
    const { svc } = make();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "COMMENT" as never,
        targetId: "missing",
        category: "SPAM" as never,
        motif: "SPAM_PROMOTIONAL" as never,
      }),
    ).rejects.toThrow();
  });

  it("rejects reporting one's own comment", async () => {
    const { svc } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ authorId: "reporter1", deletedAt: null }),
      },
    });
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "COMMENT" as never,
        targetId: "c1",
        category: "SPAM" as never,
        motif: "SPAM_PROMOTIONAL" as never,
      }),
    ).rejects.toThrow();
  });

  it("rejects a duplicate pending report from the same person", async () => {
    const { svc } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ authorId: "author", deletedAt: null }),
      },
      report: { findFirst: vi.fn().mockResolvedValue({ id: "r1" }) },
    });
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "COMMENT" as never,
        targetId: "c1",
        category: "SPAM" as never,
        motif: "SPAM_PROMOTIONAL" as never,
      }),
    ).rejects.toThrow();
  });

  // Two submissions at once both passed the "already filed?" read: the
  // unique index answers the second (audit 2026-11-17, BUG-74).
  it("answers a report the index refuses as already filed", async () => {
    const { svc } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ authorId: "author", deletedAt: null }),
      },
      report: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
            code: "P2002",
            clientVersion: "test",
          }),
        ),
      },
    });

    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "COMMENT" as never,
        targetId: "c1",
        category: "SPAM" as never,
        motif: "SPAM_PROMOTIONAL" as never,
      }),
    ).rejects.toMatchObject({ code: "reports.already_filed" });
  });

  it("persists a report with a valid category/motif pair", async () => {
    const { svc, prisma, events } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ authorId: "author", deletedAt: null }),
      },
    });
    await svc.create({
      reporterId: "reporter1",
      targetType: "COMMENT" as never,
      targetId: "c1",
      category: "SPAM" as never,
      motif: "SPAM_PROMOTIONAL" as never,
    });
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: {
        reporterId: "reporter1",
        targetType: "COMMENT",
        targetId: "c1",
        category: "SPAM",
        motif: "SPAM_PROMOTIONAL",
        reason: null,
        targetOwnerId: "author",
      },
    });
    expect(events.emitReportsCount).toHaveBeenCalled();
  });

  it("persists OTHER with a trimmed reason and no motif", async () => {
    const { svc, prisma } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ authorId: "author", deletedAt: null }),
      },
    });
    await svc.create({
      reporterId: "reporter1",
      targetType: "COMMENT" as never,
      targetId: "c1",
      category: "OTHER" as never,
      reason: "  something specific  ",
    });
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: {
        reporterId: "reporter1",
        targetType: "COMMENT",
        targetId: "c1",
        category: "OTHER",
        motif: null,
        reason: "something specific",
        targetOwnerId: "author",
      },
    });
  });

  it("rejects OTHER with no reason", async () => {
    const { svc } = make();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "COMMENT" as never,
        targetId: "c1",
        category: "OTHER" as never,
      }),
    ).rejects.toThrow();
  });

  it("rejects a motif that doesn't belong to the given category", async () => {
    const { svc } = make();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "COMMENT" as never,
        targetId: "c1",
        category: "SPAM" as never,
        motif: "HARASSMENT_INSULTS" as never,
      }),
    ).rejects.toThrow();
  });

  it("rejects a non-OTHER category with no motif", async () => {
    const { svc } = make();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "COMMENT" as never,
        targetId: "c1",
        category: "SPAM" as never,
      }),
    ).rejects.toThrow();
  });
});

describe("ReportService.create — reviews", () => {
  it("rejects a missing review", async () => {
    const { svc } = make();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "REVIEW" as never,
        targetId: "missing",
        category: "MISLEADING_REVIEW" as never,
        motif: "MISLEADING_REVIEW_MANIPULATION" as never,
      }),
    ).rejects.toThrow();
  });

  it("rejects reporting one's own review", async () => {
    const { svc, prisma } = make({
      review: {
        findUnique: vi.fn().mockResolvedValue({ userId: "reporter1" }),
      },
    });
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "REVIEW" as never,
        targetId: "r1",
        category: "MISLEADING_REVIEW" as never,
        motif: "MISLEADING_REVIEW_MANIPULATION" as never,
      }),
    ).rejects.toThrow();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("files a report against someone else's review", async () => {
    const { svc, prisma } = make({
      review: { findUnique: vi.fn().mockResolvedValue({ userId: "author" }) },
    });
    await svc.create({
      reporterId: "reporter1",
      targetType: "REVIEW" as never,
      targetId: "r1",
      category: "SPOILER" as never,
      motif: "SPOILER_UNTAGGED" as never,
    });
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ targetType: "REVIEW", targetId: "r1" }),
    });
  });
});

describe("ReportService.create — category per target", () => {
  it("rejects the misleading-review category on a comment", async () => {
    const { svc, prisma } = make({
      comment: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ authorId: "author", deletedAt: null }),
      },
    });
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "COMMENT" as never,
        targetId: "c1",
        category: "MISLEADING_REVIEW" as never,
        motif: "MISLEADING_REVIEW_MANIPULATION" as never,
      }),
    ).rejects.toThrow();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("accepts an off-topic review report", async () => {
    const { svc, prisma } = make({
      review: { findUnique: vi.fn().mockResolvedValue({ userId: "author" }) },
    });
    await svc.create({
      reporterId: "reporter1",
      targetType: "REVIEW" as never,
      targetId: "r1",
      category: "MISLEADING_REVIEW" as never,
      motif: "MISLEADING_REVIEW_OFF_TOPIC" as never,
    });
    expect(prisma.report.create).toHaveBeenCalled();
  });
});

describe("ReportService.create — profiles", () => {
  const withUser = () =>
    make({ user: { findUnique: vi.fn().mockResolvedValue({ id: "u2" }) } });

  it("files a report on the part of the profile it is about", async () => {
    const { svc, prisma } = withUser();
    await svc.create({
      reporterId: "reporter1",
      targetType: "USER" as never,
      targetId: "u2",
      category: "HATE_SPEECH" as never,
      motif: "HATE_RACISM" as never,
      profilePart: "PHOTO" as never,
    });
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        targetType: "USER",
        targetId: "u2",
        profilePart: "PHOTO",
      }),
    });
  });

  it("requires the part of the profile", async () => {
    const { svc, prisma } = withUser();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "USER" as never,
        targetId: "u2",
        category: "SPAM" as never,
        motif: "SPAM_PROMOTIONAL" as never,
      }),
    ).rejects.toThrow();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("rejects a category that can't happen on that part", async () => {
    const { svc, prisma } = withUser();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "USER" as never,
        targetId: "u2",
        category: "VIOLENCE" as never,
        motif: "VIOLENCE_GRAPHIC" as never,
        profilePart: "NAME" as never,
      }),
    ).rejects.toThrow();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("rejects reporting one's own profile", async () => {
    const { svc } = make({
      user: { findUnique: vi.fn().mockResolvedValue({ id: "reporter1" }) },
    });
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "USER" as never,
        targetId: "reporter1",
        category: "NONCOMPLIANT_ACCOUNT" as never,
        motif: "ACCOUNT_BOT" as never,
        profilePart: "BEHAVIOUR" as never,
      }),
    ).rejects.toMatchObject({ code: "reports.cannot_report_own_content" });
  });
});

describe("ReportService.create — lists", () => {
  const withList = () =>
    make({
      list: {
        findUnique: vi.fn().mockResolvedValue({
          userId: "owner",
          members: [{ userId: "editor" }],
        }),
      },
    });

  it("files a report against someone else's list", async () => {
    const { svc, prisma } = withList();
    await svc.create({
      reporterId: "reporter1",
      targetType: "LIST" as never,
      targetId: "l1",
      category: "SPOILER" as never,
      motif: "SPOILER_UNTAGGED" as never,
    });
    expect(prisma.report.create).toHaveBeenCalled();
  });

  it("won't let an editor report the list they edit", async () => {
    const { svc, prisma } = withList();
    await expect(
      svc.create({
        reporterId: "editor",
        targetType: "LIST" as never,
        targetId: "l1",
        category: "SPAM" as never,
        motif: "SPAM_PROMOTIONAL" as never,
      }),
    ).rejects.toMatchObject({ code: "reports.cannot_report_own_content" });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("rejects impersonation, which a list can't do", async () => {
    const { svc, prisma } = withList();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "LIST" as never,
        targetId: "l1",
        category: "IMPERSONATION" as never,
        motif: "IMPERSONATION_REAL_PERSON" as never,
      }),
    ).rejects.toThrow();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("requires the law at stake for another offence", async () => {
    const { svc, prisma } = withList();
    await expect(
      svc.create({
        reporterId: "reporter1",
        targetType: "LIST" as never,
        targetId: "l1",
        category: "ILLEGAL_CONTENT" as never,
        motif: "ILLEGAL_OTHER" as never,
        reason: "  ",
      }),
    ).rejects.toMatchObject({ code: "reports.reason_required" });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });
});

describe("ReportService.list — target resolution", () => {
  it("resolves a REVIEW target to its rating and excerpt, with its author", async () => {
    const { svc } = make({
      report: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "r1",
            targetType: "REVIEW",
            targetId: "rev1",
            reason: null,
            status: "PENDING",
            createdAt: new Date(),
            resolvedAt: null,
            reporter: {
              id: "u1",
              username: "u1",
              displayName: "U1",
              profileAccess: "PUBLIC",
            },
          },
        ]),
      },
      review: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "rev1",
            rating: 3,
            text: "fake review",
            targetType: "MEDIA",
            targetId: "m1",
            user: { username: "troll" },
          },
        ]),
      },
    });
    const page = await svc.list(undefined, parsePageQuery("1", "20", 20));
    expect(page.items[0].target?.targetOwnerUsername).toBe("troll");
    expect(page.items[0].target?.label).toContain("3/10");
    expect(page.items[0].target?.label).toContain("fake review");
  });

  it("loads every reviewed target of a page in one query", async () => {
    const reportRow = (id: string, targetId: string) => ({
      id,
      targetType: "REVIEW",
      targetId,
      reason: null,
      status: "PENDING",
      createdAt: new Date(),
      resolvedAt: null,
      reporter: null,
    });
    const reviewRow = (id: string) => ({
      id,
      rating: 5,
      text: null,
      targetType: "MEDIA",
      targetId: "m1",
      user: { username: "someone" },
    });
    const { svc, prisma } = make({
      report: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            reportRow("r1", "rev1"),
            reportRow("r2", "rev2"),
          ]),
      },
      review: {
        findMany: vi
          .fn()
          .mockResolvedValue([reviewRow("rev1"), reviewRow("rev2")]),
      },
    });
    const page = await svc.list(undefined, parsePageQuery("1", "20", 20));
    expect(prisma.review.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.review.findUnique).not.toHaveBeenCalled();
    expect(page.items.map((i) => i.target?.label)).toEqual(["5/10", "5/10"]);
  });

  it("says so when a reported review's author deleted their account", async () => {
    const { svc } = make({
      report: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "r1",
            targetType: "REVIEW",
            targetId: "rev1",
            reason: null,
            status: "PENDING",
            createdAt: new Date(),
            resolvedAt: null,
            reporter: null,
          },
        ]),
      },
      review: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "rev1",
            rating: 1,
            text: null,
            targetType: "MEDIA",
            targetId: "m1",
            user: null,
          },
        ]),
      },
    });
    const page = await svc.list(undefined, parsePageQuery("1", "20", 20));
    expect(page.items[0].target).toMatchObject({
      label: "1/10",
      authorDeleted: true,
    });
    expect(page.items[0].target?.targetOwnerUsername).toBeNull();
  });

  it("resolves a COMMENT target to an excerpt", async () => {
    const { svc } = make({
      report: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "r1",
            targetType: "COMMENT",
            targetId: "c1",
            reason: null,
            status: "PENDING",
            createdAt: new Date(),
            resolvedAt: null,
            reporter: {
              id: "u1",
              username: "u1",
              displayName: "U1",
              profileAccess: "PUBLIC",
            },
          },
        ]),
      },
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          text: "this is spam",
          deletedAt: null,
          targetType: "MEDIA",
          targetId: "m1",
          author: { username: "spammer" },
        }),
      },
    });
    const page = await svc.list(undefined, parsePageQuery("1", "20", 20));
    expect(page.items[0].target?.targetOwnerUsername).toBe("spammer");
    expect(page.items[0].target?.label).toContain("this is spam");
  });

  it("shows a tombstone label for an already-deleted comment", async () => {
    const { svc } = make({
      report: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "r1",
            targetType: "COMMENT",
            targetId: "c1",
            reason: null,
            status: "PENDING",
            createdAt: new Date(),
            resolvedAt: null,
            reporter: {
              id: "u1",
              username: "u1",
              displayName: "U1",
              profileAccess: "PUBLIC",
            },
          },
        ]),
      },
      comment: {
        findUnique: vi.fn().mockResolvedValue({
          text: null,
          deletedAt: new Date(),
          targetType: "MEDIA",
          targetId: "m1",
          author: { username: "spammer" },
        }),
      },
    });
    const page = await svc.list(undefined, parsePageQuery("1", "20", 20));
    // Flagged, not worded: the admin's own locale words it on the web side.
    expect(page.items[0].target).toMatchObject({ label: "", deleted: true });
  });
});

describe("ReportService.findOne", () => {
  it("returns the target type/id for takedown routing", async () => {
    const { svc } = make({
      report: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ targetType: "COMMENT", targetId: "c1" }),
      },
    });
    await expect(svc.findOne("r1")).resolves.toEqual({
      targetType: "COMMENT",
      targetId: "c1",
    });
  });

  it("returns null for an unknown report", async () => {
    const { svc } = make();
    await expect(svc.findOne("missing")).resolves.toBeNull();
  });
});

describe("ReportService.resolve", () => {
  it("throws when the report is not (still) pending", async () => {
    const { svc } = make({
      report: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    });
    await expect(svc.resolve("admin1", "r1", "RESOLVED")).rejects.toThrow();
  });

  it("marks a pending report resolved and pushes the live admin count", async () => {
    const { svc, prisma, events } = make();
    await svc.resolve("admin1", "r1", "RESOLVED");
    expect(prisma.report.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "r1", status: "PENDING" },
        data: expect.objectContaining({
          status: "RESOLVED",
          resolvedById: "admin1",
        }),
      }),
    );
    expect(events.emitReportsCount).toHaveBeenCalled();
  });

  it("notifies the reporter in-app of the outcome, DSA art. 16(5)", async () => {
    const { svc, notifications, prisma } = make({
      report: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({
          reporter: { id: "reporter1", locale: "fr" },
        }),
      },
    });
    await svc.resolve("admin1", "r1", "DISMISSED");
    expect(notifications.createInTransaction).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        userId: "reporter1",
        type: "REPORT_RESOLVED",
        title: "Ton signalement a été traité",
        body: "Nous n'avons pas donné suite à ton signalement.",
        dedupeKey: "report:r1:resolved",
        data: { outcome: "DISMISSED" },
      }),
    );
    expect(notifications.publishCreated).toHaveBeenCalledWith(
      "reporter1",
      "REPORT_RESOLVED",
    );
  });

  it("localizes the resolution notification to the reporter's language", async () => {
    const { svc, notifications, prisma } = make({
      report: {
        findUnique: vi.fn().mockResolvedValue({
          reporter: { id: "reporter1", locale: "en" },
        }),
      },
    });

    await svc.resolve("admin1", "r1", "RESOLVED");

    expect(notifications.createInTransaction).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        userId: "reporter1",
        title: "Your report has been reviewed",
        body: "Action has been taken following your report.",
        dedupeKey: "report:r1:resolved",
      }),
    );
    expect(notifications.publishCreated).toHaveBeenCalledWith(
      "reporter1",
      "REPORT_RESOLVED",
    );
  });

  it("skips the reporter notification when the reporter's account is gone", async () => {
    const { svc, notifications } = make({
      report: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ reporter: null }),
      },
    });
    await svc.resolve("admin1", "r1", "RESOLVED");
    expect(notifications.createInTransaction).not.toHaveBeenCalled();
  });

  it("does not publish resolution when the notification write fails", async () => {
    const { svc, notifications, events } = make({
      report: {
        findUnique: vi.fn().mockResolvedValue({
          reporter: { id: "reporter1", locale: "fr" },
        }),
      },
    });
    vi.mocked(notifications.createInTransaction).mockRejectedValue(
      new Error("notification write failed"),
    );

    await expect(svc.resolve("admin1", "r1", "RESOLVED")).rejects.toThrow(
      "notification write failed",
    );
    expect(events.emitReportsCount).not.toHaveBeenCalled();
  });

  it("does not report a failed resolution after a post-commit realtime error", async () => {
    const { svc, events } = make({
      events: {
        emitReportsCount: vi.fn().mockImplementation(() => {
          throw new Error("socket unavailable");
        }),
      },
    });

    await expect(
      svc.resolve("admin1", "r1", "RESOLVED"),
    ).resolves.toBeUndefined();
    expect(events.emitReportsCount).toHaveBeenCalledOnce();
  });
});

describe("ReportService.list — reporterId filter", () => {
  it("adds reporterId to the where clause when provided", async () => {
    const { svc, prisma } = make();
    await svc.list("PENDING", parsePageQuery("1", "20", 20), "reporter1");
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: "PENDING", reporterId: "reporter1" },
      }),
    );
  });

  it("omits reporterId from the where clause when not provided", async () => {
    const { svc, prisma } = make();
    await svc.list("PENDING", parsePageQuery("1", "20", 20));
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "PENDING" } }),
    );
  });
});

describe("ReportService.listAgainstUser", () => {
  it("limits the admin drawer to the default page size", async () => {
    const { svc, prisma } = make();
    await svc.listAgainstUser("user1");
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: DEFAULT_PAGE_SIZE }),
    );
  });

  // It read every comment, review, list and message id of the user to build
  // an IN (…) list, while targetOwnerId (filled since its migration, and at
  // every report) already covers their content (audit 2026-11-17, PRF-20).
  it("matches reports on the user or on content of theirs, without reading their content", async () => {
    const content = { findMany: vi.fn() };
    const { svc, prisma } = make({
      comment: content,
      review: content,
      list: content,
      message: content,
    });
    await svc.listAgainstUser("user1");
    expect(prisma.report.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { targetOwnerId: "user1" },
            { targetType: "USER", targetId: "user1" },
          ],
        },
      }),
    );
    expect(content.findMany).not.toHaveBeenCalled();
  });
});

describe("ReportService — a reported message", () => {
  // Moderators have no other way into a private conversation: the queue
  // carries the reported message among the few around it.
  it("shows it among the messages around it, oldest first", async () => {
    const at = (time: string) => new Date(`2026-10-06T${time}:00Z`);
    const message = (id: string, time: string, author: string) => ({
      id,
      text: `texte ${id}`,
      createdAt: at(time),
      author: { username: author },
    });
    const { svc } = make({
      report: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "r1",
            targetType: "MESSAGE",
            targetId: "m2",
            category: "HARASSMENT",
            motif: "HARASSMENT_INSULTS",
            profilePart: null,
            reason: null,
            status: "PENDING",
            createdAt: at("22:00"),
            resolvedAt: null,
            reporter: null,
          },
        ]),
      },
      message: {
        findUnique: vi.fn().mockResolvedValue({
          text: "texte m2",
          deletedAt: null,
          author: { username: "max" },
          conversationId: "cv1",
          createdAt: at("21:31"),
        }),
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            message("m2", "21:31", "max"),
            message("m1", "21:30", "lea"),
          ])
          .mockResolvedValueOnce([message("m3", "21:32", "lea")]),
      },
    });

    const { items } = await svc.list("PENDING", parsePageQuery("1", "20", 20));

    expect(items[0].target).toMatchObject({
      label: "texte m2",
      href: null,
      targetOwnerUsername: "max",
    });
    expect(items[0].target?.context).toEqual([
      expect.objectContaining({ text: "texte m1", reported: false }),
      expect.objectContaining({ text: "texte m2", reported: true }),
      expect.objectContaining({ text: "texte m3", reported: false }),
    ]);
  });

  it("can't be reported by its own author", async () => {
    const { svc } = make({
      message: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ authorId: "max", deletedAt: null }),
      },
    });

    await expect(
      svc.create({
        reporterId: "max",
        targetType: "MESSAGE",
        targetId: "m2",
        category: "HARASSMENT",
        motif: "HARASSMENT_INSULTS",
      }),
    ).rejects.toBeInstanceOf(AppException);
  });
});

describe("ReportService.sendDailyDigest", () => {
  it("sends nothing when there are no pending reports", async () => {
    const { svc, mail } = make({
      report: { count: vi.fn().mockResolvedValue(0) },
    });
    const sent = await svc.sendDailyDigest();
    expect(sent).toBe(0);
    expect(mail.sendReportsDigest).not.toHaveBeenCalled();
  });

  it("emails every admin the pending count", async () => {
    const { svc, prisma, mail } = make({
      report: { count: vi.fn().mockResolvedValue(2) },
      user: {
        findMany: vi.fn().mockResolvedValue([
          { email: "a@x.com", locale: "fr" },
          { email: "b@x.com", locale: "en" },
        ]),
      },
    });
    const sent = await svc.sendDailyDigest();
    expect(sent).toBe(2);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { role: "ADMIN" } }),
    );
    expect(mail.sendReportsDigest).toHaveBeenCalledWith(
      { email: "a@x.com", locale: "fr" },
      2,
    );
    expect(mail.sendReportsDigest).toHaveBeenCalledWith(
      { email: "b@x.com", locale: "en" },
      2,
    );
  });
});

describe("ReportService — content changed or gone since the report", () => {
  const reportedAt = new Date("2026-10-10T10:00:00Z");
  const reportRow = (id: string, targetId: string, owner: string | null) => ({
    id,
    targetType: "REVIEW",
    targetId,
    category: null,
    motif: null,
    profilePart: null,
    reason: null,
    status: "PENDING",
    createdAt: reportedAt,
    resolvedAt: null,
    targetOwnerId: owner,
    targetOwner: owner ? { username: "troll" } : null,
    reporter: null,
  });
  const review = (id: string, updatedAt: Date) => ({
    id,
    rating: 2,
    text: "now harmless",
    updatedAt,
    targetType: "MEDIA",
    targetId: "m1",
    user: { username: "troll" },
  });

  it("flags a review edited after it was reported, not one left alone", async () => {
    const { svc } = make({
      report: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            reportRow("r1", "edited", "troll-id"),
            reportRow("r2", "untouched", "troll-id"),
          ]),
      },
      review: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            review("edited", new Date("2026-10-10T11:00:00Z")),
            review("untouched", new Date("2026-10-09T09:00:00Z")),
          ]),
      },
    });

    const { items } = await svc.list(undefined, parsePageQuery("1", "20", 20));

    expect(items.map((r) => r.target?.editedAfterReport)).toEqual([
      true,
      false,
    ]);
  });

  // An author deleting what got reported keeps that report on their record:
  // it counts against them like any other.
  it("counts every report on the owner's content, deleted content included", async () => {
    const groupBy = vi
      .fn()
      .mockResolvedValue([{ targetOwnerId: "troll-id", _count: { _all: 4 } }]);
    const { svc } = make({
      report: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            reportRow("r1", "gone", "troll-id"),
            reportRow("r2", "gone-too", null),
          ]),
        groupBy,
      },
    });

    const { items } = await svc.list(undefined, parsePageQuery("1", "20", 20));

    expect(groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { targetOwnerId: { in: ["troll-id"] } },
      }),
    );
    expect(items.map((r) => [r.target, r.targetOwner])).toEqual([
      [null, { username: "troll", reportCount: 4 }],
      [null, null],
    ]);
  });
});
