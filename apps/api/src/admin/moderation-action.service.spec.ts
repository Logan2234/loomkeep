import { vi, type Mock } from "vitest";
import type { AuthService } from "../auth/auth.service";
import type { ChatService } from "../chat/chat.service";
import type { CommentService } from "../comments/comment.service";
import type { ListService } from "../lists/list.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { ModerationReasonBody } from "../reports/dto/moderation-reason.dto";
import type { ModerationDecisionService } from "../reports/moderation-decision.service";
import type { ReportService } from "../reports/report.service";
import type { ReviewService } from "../reviews/review.service";
import { ModerationActionService } from "./moderation-action.service";

const REASON_BODY: ModerationReasonBody = {
  reasonText: "Insultes répétées envers un autre utilisateur.",
  legalBasis: "TOS_BREACH",
  tosClause: "§7 — Règles de conduite",
};

function makeService(
  overrides: {
    findReport?: Mock;
    adminRemove?: Mock;
    adminRemoveReview?: Mock;
    findUniqueUser?: Mock;
  } = {},
) {
  const reports = {
    resolve: vi.fn(),
    resolveInTransaction: vi.fn().mockResolvedValue("reporter1"),
    publishResolution: vi.fn(),
  } as unknown as ReportService;

  const comments = {
    adminRemove:
      overrides.adminRemove ??
      vi.fn().mockResolvedValue({
        authorId: "author1",
        text: "commentaire",
        targetType: "MEDIA",
        targetId: "m1",
      }),
    publishAdminRemoval: vi.fn(),
  } as unknown as CommentService;

  const reviews = {
    adminRemove:
      overrides.adminRemoveReview ??
      vi.fn().mockResolvedValue({
        authorId: "author1",
        rating: 1,
        text: "nul, allez voir l'autre film",
      }),
  } as unknown as ReviewService;

  const prisma = {
    $transaction: vi.fn(async (action: (tx: unknown) => Promise<unknown>) =>
      action(prisma),
    ),
    report: {
      findUnique:
        overrides.findReport ??
        vi.fn().mockResolvedValue({
          targetType: "COMMENT",
          targetId: "c1",
          category: "HARASSMENT",
          motif: "HARASSMENT_INSULTS",
          status: "PENDING",
        }),
    },
    userAvatar: { deleteMany: vi.fn() },
    user: {
      update: vi.fn().mockResolvedValue({}),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        email: "author@example.com",
        locale: "fr",
        username: "author1",
      }),
      findUnique:
        overrides.findUniqueUser ??
        vi.fn().mockResolvedValue({
          email: "author@example.com",
          username: "author1",
        }),
    },
  } as unknown as PrismaService;

  const moderationDecisions = {
    record: vi.fn(),
    recordForReportInTransaction: vi.fn().mockResolvedValue(DECISION),
    recordManyForReportInTransaction: vi.fn(
      async (_tx: unknown, inputs: unknown[]) => inputs.map(() => DECISION),
    ),
    sendEmail: vi.fn().mockResolvedValue(undefined),
    sendNotice: vi.fn().mockResolvedValue(undefined),
    publishForReport: vi.fn(),
  } as unknown as ModerationDecisionService;

  const lists = {
    adminRemove: vi.fn().mockResolvedValue({
      ownerId: "owner1",
      title: "Liste",
      description: null,
      itemCount: 3,
    }),
  } as unknown as ListService;

  const auth = {
    revokeAllSessions: vi.fn().mockResolvedValue(undefined),
  } as unknown as AuthService;

  const chat = {
    adminRemove: vi.fn(),
    publishAdminRemoval: vi.fn(),
  } as unknown as ChatService;
  const service = new ModerationActionService(
    prisma,
    reports,
    moderationDecisions,
    comments,
    reviews,
    lists,
    chat,
    auth,
  );
  return {
    service,
    reports,
    comments,
    reviews,
    prisma,
    moderationDecisions,
    lists,
    auth,
  };
}

const DECISION = {
  id: "decision-1",
  decidedAt: new Date("2026-10-03T10:15:00Z"),
};

const ADMIN = "admin1";

describe("ModerationActionService.takeDown", () => {
  it("groups removal, decision and resolution in one transaction before delivering the notice", async () => {
    const { service, prisma, reports, comments, moderationDecisions } =
      makeService();

    await service.takeDown(ADMIN, "r1", REASON_BODY);

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(comments.adminRemove).toHaveBeenCalledWith("c1", prisma);
    expect(
      moderationDecisions.recordForReportInTransaction,
    ).toHaveBeenCalledWith(prisma, expect.objectContaining({ reportId: "r1" }));
    expect(reports.resolveInTransaction).toHaveBeenCalledWith(
      prisma,
      "admin1",
      "r1",
      "RESOLVED",
    );
    expect(moderationDecisions.record).not.toHaveBeenCalled();
    expect(moderationDecisions.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ reportId: "r1" }),
      DECISION,
    );
  });

  it("persists the notice and commits the comment removal with the resolution", async () => {
    const { service, reports, comments, moderationDecisions, prisma } =
      makeService();

    await service.takeDown(ADMIN, "r1", REASON_BODY);

    expect(comments.adminRemove).toHaveBeenCalledWith("c1", prisma);
    expect(
      moderationDecisions.recordForReportInTransaction,
    ).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        measure: "COMMENT_REMOVED",
        targetType: "COMMENT",
        targetId: "c1",
        subjectUserId: "author1",
        subjectEmail: "author@example.com",
        subjectUsername: "author1",
        reasonCategory: "HARASSMENT",
        reasonMotif: "HARASSMENT_INSULTS",
        reasonText: REASON_BODY.reasonText,
        contentSnapshot: "commentaire",
        decidedById: "admin1",
        reportId: "r1",
      }),
    );
    expect(reports.publishResolution).toHaveBeenCalledWith("reporter1");
    expect(comments.publishAdminRemoval).toHaveBeenCalledWith("MEDIA", "m1");
  });

  it("skips the notice when the comment's author account is already gone", async () => {
    const { service, moderationDecisions } = makeService({
      adminRemove: vi.fn().mockResolvedValue({
        authorId: null,
        text: "commentaire",
        targetType: "MEDIA",
        targetId: "m1",
      }),
    });

    await service.takeDown(ADMIN, "r1", REASON_BODY);

    expect(
      moderationDecisions.recordForReportInTransaction,
    ).not.toHaveBeenCalled();
  });

  it("resolves without touching a comment for a non-COMMENT target", async () => {
    const { service, reports, comments, moderationDecisions } = makeService({
      findReport: vi.fn().mockResolvedValue({
        targetType: "USER",
        targetId: "u1",
        category: null,
        motif: null,
        status: "PENDING",
      }),
    });

    await service.takeDown(ADMIN, "r1", REASON_BODY);

    expect(comments.adminRemove).not.toHaveBeenCalled();
    expect(
      moderationDecisions.recordForReportInTransaction,
    ).not.toHaveBeenCalled();
    expect(reports.resolveInTransaction).toHaveBeenCalled();
  });

  it("removes a reported review and records its rating and text as the snapshot", async () => {
    const { service, reports, comments, reviews, moderationDecisions, prisma } =
      makeService({
        findReport: vi.fn().mockResolvedValue({
          targetType: "REVIEW",
          targetId: "rev1",
          category: "MISLEADING_REVIEW",
          motif: "MISLEADING_REVIEW_OFF_TOPIC",
          status: "PENDING",
        }),
      });

    await service.takeDown(ADMIN, "r1", REASON_BODY);

    expect(reviews.adminRemove).toHaveBeenCalledWith("rev1", prisma);
    expect(comments.adminRemove).not.toHaveBeenCalled();
    expect(
      moderationDecisions.recordForReportInTransaction,
    ).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        measure: "REVIEW_REMOVED",
        targetType: "REVIEW",
        targetId: "rev1",
        subjectUserId: "author1",
        reasonMotif: "MISLEADING_REVIEW_OFF_TOPIC",
        contentSnapshot: "1/10 — nul, allez voir l'autre film",
      }),
    );
    expect(reports.publishResolution).toHaveBeenCalledWith("reporter1");
  });

  it("snapshots a text-less review as its rating alone", async () => {
    const { service, moderationDecisions } = makeService({
      findReport: vi.fn().mockResolvedValue({
        targetType: "REVIEW",
        targetId: "rev1",
        category: "MISLEADING_REVIEW",
        motif: "MISLEADING_REVIEW_MANIPULATION",
        status: "PENDING",
      }),
      adminRemoveReview: vi
        .fn()
        .mockResolvedValue({ authorId: "author1", rating: 0, text: null }),
    });

    await service.takeDown(ADMIN, "r1", REASON_BODY);

    expect(
      moderationDecisions.recordForReportInTransaction,
    ).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ contentSnapshot: "0/10" }),
    );
  });

  it("404s on an unknown report", async () => {
    const { service } = makeService({
      findReport: vi.fn().mockResolvedValue(null),
    });

    await expect(
      service.takeDown(ADMIN, "missing", REASON_BODY),
    ).rejects.toThrow();
  });

  it("does not publish or send when persisting the decision fails", async () => {
    const { service, reports, comments, moderationDecisions } = makeService();
    vi.mocked(
      moderationDecisions.recordForReportInTransaction,
    ).mockRejectedValue(new Error("database unavailable"));

    await expect(service.takeDown(ADMIN, "r1", REASON_BODY)).rejects.toThrow(
      "database unavailable",
    );
    expect(comments.publishAdminRemoval).not.toHaveBeenCalled();
    expect(reports.publishResolution).not.toHaveBeenCalled();
    expect(moderationDecisions.sendEmail).not.toHaveBeenCalled();
  });

  it("does not turn a committed takedown into an error when email dispatch fails", async () => {
    const { service, reports, moderationDecisions } = makeService();
    vi.mocked(moderationDecisions.sendEmail).mockRejectedValue(
      new Error("SMTP unavailable"),
    );

    await expect(
      service.takeDown(ADMIN, "r1", REASON_BODY),
    ).resolves.toBeUndefined();
    expect(reports.publishResolution).toHaveBeenCalled();
  });

  it("returns after the commit without waiting for SMTP", async () => {
    const { service, moderationDecisions } = makeService();
    vi.mocked(moderationDecisions.sendEmail).mockImplementation(
      () => new Promise<void>(() => {}),
    );

    await expect(
      service.takeDown(ADMIN, "r1", REASON_BODY),
    ).resolves.toBeUndefined();
    expect(moderationDecisions.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ reportId: "r1" }),
      DECISION,
    );
  });

  it("does not remove content for a report already resolved", async () => {
    const { service, comments } = makeService({
      findReport: vi.fn().mockResolvedValue({ status: "RESOLVED" }),
    });

    await expect(service.takeDown(ADMIN, "r1", REASON_BODY)).rejects.toThrow();
    expect(comments.adminRemove).not.toHaveBeenCalled();
  });
});

describe("ModerationActionService.takeProfileMeasures", () => {
  const PROFILE_REPORT = vi.fn().mockResolvedValue({
    targetType: "USER",
    targetId: "u1",
    category: "HATE_SPEECH",
    motif: "HATE_RACISM",
    status: "PENDING",
  });

  it("records one decision per measure, sends one notice and ends the sessions of a suspended account", async () => {
    const { service, prisma, moderationDecisions, auth } = makeService({
      findReport: PROFILE_REPORT,
      findUniqueUser: vi
        .fn()
        .mockResolvedValue({ bio: "bio", displayName: "Tom" }),
    });
    const until = new Date(Date.now() + 7 * 86_400_000).toISOString();

    await service.takeProfileMeasures(ADMIN, "r1", {
      ...REASON_BODY,
      removeAvatar: true,
      clearBio: true,
      suspendUntil: until,
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: expect.objectContaining({
        avatarUpdatedAt: null,
        bio: null,
        suspendedUntil: new Date(until),
      }),
    });
    expect(prisma.userAvatar.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1" },
    });
    const [, notices] = (
      moderationDecisions.recordManyForReportInTransaction as Mock
    ).mock.calls[0];
    expect(notices.map((n: { measure: string }) => n.measure)).toEqual([
      "AVATAR_REMOVED",
      "BIO_CLEARED",
      "ACCOUNT_SUSPENDED",
    ]);
    expect(moderationDecisions.sendNotice).toHaveBeenCalledOnce();
    expect(auth.revokeAllSessions).toHaveBeenCalledWith("u1");
  });

  it("refuses a suspension that would already be over", async () => {
    const { service, prisma } = makeService({
      findReport: PROFILE_REPORT,
    });

    await expect(
      service.takeProfileMeasures(ADMIN, "r1", {
        ...REASON_BODY,
        suspendUntil: new Date(Date.now() - 1000).toISOString(),
      }),
    ).rejects.toMatchObject({ code: "validation.failed" });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("won't apply profile measures to a report about something else", async () => {
    const { service, prisma } = makeService();

    await expect(
      service.takeProfileMeasures(ADMIN, "r1", {
        ...REASON_BODY,
        clearBio: true,
      }),
    ).rejects.toMatchObject({ code: "admin.report_not_found" });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});

describe("ModerationActionService.removeList", () => {
  it("deletes the list and notifies its owner", async () => {
    const { service, lists, moderationDecisions, prisma } = makeService({
      findReport: vi.fn().mockResolvedValue({
        targetType: "LIST",
        targetId: "l1",
        category: "ILLEGAL_CONTENT",
        motif: "ILLEGAL_PIRACY_LINK",
        status: "PENDING",
      }),
    });

    await service.removeList(ADMIN, "r1", REASON_BODY);

    expect(lists.adminRemove).toHaveBeenCalledWith("l1", prisma);
    const [, notices] = (
      moderationDecisions.recordManyForReportInTransaction as Mock
    ).mock.calls[0];
    expect(notices).toEqual([
      expect.objectContaining({
        measure: "LIST_REMOVED",
        subjectUserId: "owner1",
      }),
    ]);
  });
});
