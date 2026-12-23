import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  ModerationMeasure,
  type ReportCategory,
  type ReportMotif,
  type ReportTargetType,
} from "@loomkeep/shared/enums";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { AuthService } from "../auth/auth.service";
import { ChatService } from "../chat/chat.service";
import { CommentService } from "../comments/comment.service";
import { AppException } from "../common/app.exception";
import { ListService } from "../lists/list.service";
import { PrismaService } from "../prisma/prisma.service";
import type { ModerationReasonBody } from "../reports/dto/moderation-reason.dto";
import type { ProfileMeasuresBody } from "../reports/dto/profile-measures.dto";
import {
  ModerationDecisionService,
  type ModerationDecisionIdentity,
  type RecordModerationDecisionInput,
} from "../reports/moderation-decision.service";
import { ReportService } from "../reports/report.service";
import { ReviewService } from "../reviews/review.service";
import { moderateProfile } from "../users/user.writer";

interface PendingReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  category: ReportCategory | null;
  motif: ReportMotif | null;
}

type ReportNotice = RecordModerationDecisionInput & { reportId: string };

/** What an admin can do about a report: each measure, its DSA notice and the report's closing. */
@Injectable()
export class ModerationActionService {
  private readonly logger = new Logger(ModerationActionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportService,
    private readonly moderationDecisions: ModerationDecisionService,
    private readonly comments: CommentService,
    private readonly reviews: ReviewService,
    private readonly lists: ListService,
    private readonly chat: ChatService,
    private readonly auth: AuthService,
  ) {}

  /**
   * Removes the reported content itself (comment tombstone or review
   * deletion), persists its author's DSA art. 17 notice, and resolves the
   * report in one transaction. Email delivery follows the commit.
   */
  async takeDown(
    adminId: string,
    reportId: string,
    body: ModerationReasonBody,
  ): Promise<void> {
    const committed = await this.prisma.$transaction(async (tx) => {
      const report = await this.pendingReport(tx, reportId);

      const removal = await this.removeContent(
        report.targetType,
        report.targetId,
        tx,
      );
      let notice: ReportNotice | null = null;
      let notifiedAuthorId: string | null = null;
      let decision: ModerationDecisionIdentity | null = null;

      if (removal?.authorId) {
        const author = await tx.user.findUnique({
          where: { id: removal.authorId },
          select: { email: true, locale: true, username: true },
        });

        if (author) {
          notice = {
            ...this.noticeBase(adminId, report, body),
            measure: removal.measure,
            subjectUserId: removal.authorId,
            subjectEmail: author.email,
            subjectLocale: author.locale,
            subjectUsername: author.username,
            contentSnapshot: removal.snapshot,
          };
          decision =
            await this.moderationDecisions.recordForReportInTransaction(
              tx,
              notice,
            );
          notifiedAuthorId = removal.authorId;
        }
      }

      const reporterId = await this.reports.resolveInTransaction(
        tx,
        adminId,
        reportId,
        "RESOLVED",
      );
      return { removal, reporterId, notice, notifiedAuthorId, decision };
    });

    try {
      this.reports.publishResolution(committed.reporterId);

      if (committed.removal?.commentTarget) {
        this.comments.publishAdminRemoval(
          committed.removal.commentTarget.type,
          committed.removal.commentTarget.id,
        );
      }

      if (committed.removal?.messageTarget) {
        void this.chat.publishAdminRemoval(
          committed.removal.messageTarget.conversationId,
          committed.removal.messageTarget.messageId,
        );
      }

      if (committed.notifiedAuthorId) {
        this.moderationDecisions.publishForReport(committed.notifiedAuthorId);
      }
    } catch (err) {
      this.logger.warn(
        "A moderation realtime notification could not be published",
        err,
      );
    }

    if (committed.notice && committed.decision) {
      void this.moderationDecisions
        .sendEmail(committed.notice, committed.decision)
        .catch((err) => {
          this.logger.warn("A moderation email could not be sent", err);
        });
    }
  }

  /**
   * Deletes a reported list for everyone, its editors included, keeping its
   * title and description on the decision as evidence.
   */
  async removeList(
    adminId: string,
    reportId: string,
    body: ModerationReasonBody,
  ): Promise<void> {
    await this.decide(
      adminId,
      reportId,
      "LIST",
      async (tx, report) => {
        const removed = await this.lists.adminRemove(report.targetId, tx);
        const snapshot = [removed.title, removed.description]
          .filter(Boolean)
          .join("\n");
        return {
          subjectUserId: removed.ownerId,
          measures: [
            {
              measure: ModerationMeasure.LIST_REMOVED,
              snapshot: `${snapshot}\n(${removed.itemCount})`,
            },
          ],
        };
      },
      body,
    );
  }

  /**
   * Records the decision for a reported list the admin already edited from
   * its own page (ListService grants MODERATOR access while the report is
   * pending), so its owner gets the statement of reasons.
   */
  async recordListEdit(
    adminId: string,
    reportId: string,
    body: ModerationReasonBody,
  ): Promise<void> {
    await this.decide(
      adminId,
      reportId,
      "LIST",
      async (tx, report) => {
        const list = await tx.list.findUnique({
          where: { id: report.targetId },
          select: { userId: true, title: true, description: true },
        });
        if (!list)
          throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.ListNotFound);
        return {
          subjectUserId: list.userId,
          measures: [
            {
              measure: ModerationMeasure.LIST_EDITED,
              snapshot: [list.title, list.description]
                .filter(Boolean)
                .join("\n"),
            },
          ],
        };
      },
      body,
    );
  }

  /**
   * Any combination of photo removal, bio removal, display-name change and
   * suspension on a reported profile: one decision row per measure, one
   * notice. A suspension also ends every session at once.
   */
  async takeProfileMeasures(
    adminId: string,
    reportId: string,
    body: ProfileMeasuresBody,
  ): Promise<void> {
    const suspendUntil = body.suspendUntil ? new Date(body.suspendUntil) : null;
    const displayName = body.displayName?.trim();

    if (
      (suspendUntil && suspendUntil <= new Date()) ||
      !(body.removeAvatar || body.clearBio || displayName || suspendUntil)
    ) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
        undefined,
        "Pick at least one measure, and a suspension end in the future",
      );
    }

    const subjectUserId = await this.decide(
      adminId,
      reportId,
      "USER",
      async (tx, report) => {
        const subject = await tx.user.findUnique({
          where: { id: report.targetId },
          select: { bio: true, displayName: true },
        });
        if (!subject)
          throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.UserNotFound);

        await moderateProfile(tx, report.targetId, {
          removeAvatar: body.removeAvatar,
          clearBio: body.clearBio,
          displayName,
          suspendUntil,
        });

        return {
          subjectUserId: report.targetId,
          suspendedUntil: suspendUntil,
          measures: [
            ...(body.removeAvatar
              ? [{ measure: ModerationMeasure.AVATAR_REMOVED, snapshot: null }]
              : []),
            ...(body.clearBio
              ? [
                  {
                    measure: ModerationMeasure.BIO_CLEARED,
                    snapshot: subject.bio,
                  },
                ]
              : []),
            ...(displayName
              ? [
                  {
                    measure: ModerationMeasure.DISPLAY_NAME_CHANGED,
                    snapshot: subject.displayName,
                  },
                ]
              : []),
            ...(suspendUntil
              ? [
                  {
                    measure: ModerationMeasure.ACCOUNT_SUSPENDED,
                    snapshot: null,
                  },
                ]
              : []),
          ],
        };
      },
      body,
    );

    if (suspendUntil) await this.auth.revokeAllSessions(subjectUserId);
  }

  /**
   * The shared shape of a report-driven measure: apply it, persist one
   * decision per measure and resolve the report in one transaction, then
   * publish and send the single notice. Returns the sanctioned user's id.
   */
  private async decide(
    adminId: string,
    reportId: string,
    targetType: ReportTargetType,
    apply: (
      tx: Prisma.TransactionClient,
      report: PendingReport,
    ) => Promise<{
      subjectUserId: string;
      suspendedUntil?: Date | null;
      measures: { measure: ModerationMeasure; snapshot: string | null }[];
    }>,
    body: ModerationReasonBody,
  ): Promise<string> {
    const committed = await this.prisma.$transaction(async (tx) => {
      const report = await this.pendingReport(tx, reportId, targetType);

      const applied = await apply(tx, report);
      const subject = await tx.user.findUniqueOrThrow({
        where: { id: applied.subjectUserId },
        select: { email: true, locale: true, username: true },
      });
      const notices = applied.measures.map(
        ({ measure, snapshot }): ReportNotice => ({
          ...this.noticeBase(adminId, report, body),
          measure,
          subjectUserId: applied.subjectUserId,
          subjectEmail: subject.email,
          subjectLocale: subject.locale,
          subjectUsername: subject.username,
          contentSnapshot: snapshot,
        }),
      );
      const decisions =
        await this.moderationDecisions.recordManyForReportInTransaction(
          tx,
          notices,
        );
      const reporterId = await this.reports.resolveInTransaction(
        tx,
        adminId,
        reportId,
        "RESOLVED",
      );
      return { applied, notices, decisions, reporterId };
    });

    try {
      this.reports.publishResolution(committed.reporterId);
      this.moderationDecisions.publishForReport(
        committed.applied.subjectUserId,
      );
    } catch (err) {
      this.logger.warn(
        "A moderation realtime notification could not be published",
        err,
      );
    }

    void this.moderationDecisions
      .sendNotice(
        committed.notices,
        committed.decisions,
        committed.applied.suspendedUntil,
      )
      .catch((err) => {
        this.logger.warn("A moderation email could not be sent", err);
      });

    return committed.applied.subjectUserId;
  }

  private async pendingReport(
    tx: Prisma.TransactionClient,
    id: string,
    targetType?: ReportTargetType,
  ): Promise<PendingReport> {
    const report = await tx.report.findUnique({
      where: { id },
      select: {
        targetType: true,
        targetId: true,
        category: true,
        motif: true,
        status: true,
      },
    });

    if (
      !report ||
      report.status !== "PENDING" ||
      (targetType && report.targetType !== targetType)
    ) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminReportNotFound,
      );
    }

    return { ...report, id };
  }

  /** What every decision taken on `report` records, whoever it is about. */
  private noticeBase(
    adminId: string,
    report: PendingReport,
    body: ModerationReasonBody,
  ) {
    return {
      targetType: report.targetType,
      targetId: report.targetId,
      legalBasis: body.legalBasis,
      reasonCategory: report.category,
      reasonMotif: report.motif,
      reasonText: body.reasonText,
      tosClause: body.tosClause ?? "",
      decidedById: adminId,
      reportId: report.id,
    };
  }

  /**
   * Removes the reported content for the target types that support a
   * take-down; null for the others (USER/LIST), which have their own
   * methods above.
   */
  private async removeContent(
    targetType: ReportTargetType,
    targetId: string,
    tx: Prisma.TransactionClient,
  ): Promise<{
    measure: ModerationMeasure;
    authorId: string | null;
    snapshot: string | null;
    commentTarget?: { type: string; id: string };
    messageTarget?: { conversationId: string; messageId: string };
  } | null> {
    if (targetType === "COMMENT") {
      const {
        authorId,
        text,
        targetType: type,
        targetId: id,
      } = await this.comments.adminRemove(targetId, tx);
      return {
        measure: ModerationMeasure.COMMENT_REMOVED,
        authorId,
        snapshot: text,
        commentTarget: { type, id },
      };
    }

    if (targetType === "MESSAGE") {
      const { authorId, text, conversationId } = await this.chat.adminRemove(
        targetId,
        tx,
      );
      return {
        measure: ModerationMeasure.MESSAGE_REMOVED,
        authorId,
        snapshot: text,
        messageTarget: { conversationId, messageId: targetId },
      };
    }

    if (targetType === "REVIEW") {
      const { authorId, rating, text } = await this.reviews.adminRemove(
        targetId,
        tx,
      );
      return {
        measure: ModerationMeasure.REVIEW_REMOVED,
        authorId,
        snapshot: text ? `${rating}/10 — ${text}` : `${rating}/10`,
      };
    }

    return null;
  }
}
