import { Injectable } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { forgetInvitationEmail } from "../auth/invitation.writer";
import { ChatService } from "../chat/chat.service";
import { ConversationService } from "../chat/conversation.service";
import { forgetImportRunDetails } from "../import/import-run.writer";
import { ListMemberService } from "../lists/list-member.service";
import { MailService } from "../mail/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import { forgetReviewRevisions } from "../reviews/review-revision.writer";
import { SecurityEventService } from "../security/security-event.service";
import { forgetSecurityEventDetails } from "../security/security-event.writer";

/**
 * Single deletion path shared by self-service, administrative deletion and
 * InactiveAccountService's automatic purge — all need the same
 * cascade behavior (owned lists with editors are reassigned rather than
 * cascade-deleted, see ListMemberService.reassignOwnedListsOnAccountDeletion), just
 * with a different SecurityEvent detail for traceability.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly members: ListMemberService,
    private readonly security: SecurityEventService,
    private readonly mail: MailService,
    private readonly auth: AuthService,
    private readonly chat: ChatService,
    private readonly conversations: ConversationService,
  ) {}

  async deleteAccount(
    userId: string,
    reason: "self" | "inactive" | "admin",
    detail: string,
    userAgent?: string,
  ): Promise<void> {
    const account = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        locale: true,
        username: true,
        deletionReason: true,
      },
    });

    // Evicts the session cache and closes the sockets too: the cascade alone
    // would leave a still-valid access token working for a few more seconds.
    await this.auth.revokeAllSessions(userId);

    // Recorded before the delete so the FK (onDelete: SetNull) still resolves;
    // the row itself survives the account's removal — see SecurityEvent.
    await this.security.record({
      type: "USER_DELETED",
      userId,
      detail,
      userAgent,
    });
    await this.security.forgetIps(userId);
    await forgetSecurityEventDetails(this.prisma, userId);
    await forgetImportRunDetails(this.prisma, userId);
    if (account) await forgetInvitationEmail(this.prisma, account.email);

    await this.members.reassignOwnedListsOnAccountDeletion(userId);
    await this.chat.eraseAuthor(userId);
    await forgetReviewRevisions(this.prisma, userId);

    await this.prisma.user.delete({ where: { id: userId } });
    await this.conversations.purgeEmptyConversations();

    // Written only once the account is gone, with nothing pointing back at
    // it: a cancelled deletion leaves no trace in the departure figures.
    if (account && reason === "self") {
      await this.prisma.accountDeletionFeedback.create({
        data: { reason: account.deletionReason },
      });
    }

    // The confirmation the GDPR erasure calls for; the address is used one
    // last time, after the account it belonged to is gone. Administrative
    // deletions already sent their moderation notice before reaching here.
    if (account && reason !== "admin") {
      await this.mail.send(
        "accountDeleted",
        { email: account.email, locale: account.locale },
        reason,
      );
    }
  }
}
