import { Prisma } from "@prisma/client";
import { vi, type Mock } from "vitest";
import type { AuthService } from "../auth/auth.service";
import type { ChatService } from "../chat/chat.service";
import { ConversationService } from "../chat/conversation.service";
import type { ListMemberService } from "../lists/list-member.service";
import type { MailService } from "../mail/mail.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { SecurityEventService } from "../security/security-event.service";
import { AccountDeletionService } from "./account-deletion.service";

function makeService() {
  const prisma = {
    user: {
      delete: vi.fn(),
      findUnique: vi.fn().mockResolvedValue({
        email: "alice@example.com",
        locale: "en",
        username: "alice",
        deletionReason: "MISSING_FEATURE",
      }),
    },
    accountDeletionFeedback: { create: vi.fn() },
    reviewRevision: { deleteMany: vi.fn() },
    securityEvent: { updateMany: vi.fn() },
    invitation: { updateMany: vi.fn() },
    importRun: { updateMany: vi.fn() },
  } as unknown as PrismaService;
  const lists = {
    reassignOwnedListsOnAccountDeletion: vi.fn(),
  } as unknown as ListMemberService;
  const security = {
    record: vi.fn(),
    forgetIps: vi.fn(),
  } as unknown as SecurityEventService;

  const mail = { send: vi.fn() } as unknown as MailService;

  const auth = { revokeAllSessions: vi.fn() } as unknown as AuthService;

  const chat = { eraseAuthor: vi.fn() } as unknown as ChatService;
  const conversations = {
    purgeEmptyConversations: vi.fn(),
  } as unknown as ConversationService;

  const service = new AccountDeletionService(
    prisma,
    lists,
    security,
    mail,
    auth,
    chat,
    conversations,
  );
  return { service, prisma, lists, security, mail, auth, chat, conversations };
}

describe("AccountDeletionService.deleteAccount", () => {
  it("keeps the reason a self-deletion gave, with nothing naming the account", async () => {
    const { service, prisma } = makeService();

    await service.deleteAccount("user-1", "self", "Suppression demandée");

    expect(prisma.accountDeletionFeedback.create).toHaveBeenCalledWith({
      data: { reason: "MISSING_FEATURE" },
    });
  });

  it("leaves the departure figures alone for an administrative deletion", async () => {
    const { service, prisma } = makeService();

    await service.deleteAccount("user-1", "admin", "Suppression par un admin");

    expect(prisma.accountDeletionFeedback.create).not.toHaveBeenCalled();
  });

  it("records USER_DELETED, forgets the IPs, reassigns owned lists, then deletes the account", async () => {
    const { service, prisma, lists, security } = makeService();
    const calls: string[] = [];
    (security.record as Mock).mockImplementation(async () => {
      calls.push("record");
    });
    (security.forgetIps as Mock).mockImplementation(async () => {
      calls.push("forget-ips");
    });
    (lists.reassignOwnedListsOnAccountDeletion as Mock).mockImplementation(
      async () => {
        calls.push("reassign");
      },
    );
    (prisma.user.delete as Mock).mockImplementation(async () => {
      calls.push("delete");
    });

    await service.deleteAccount(
      "user-1",
      "inactive",
      "Suppression automatique pour inactivité (>36 mois)",
    );

    expect(security.record).toHaveBeenCalledWith({
      type: "USER_DELETED",
      userId: "user-1",
      detail: "Suppression automatique pour inactivité (>36 mois)",
      userAgent: undefined,
    });
    expect(security.forgetIps).toHaveBeenCalledWith("user-1");
    expect(lists.reassignOwnedListsOnAccountDeletion).toHaveBeenCalledWith(
      "user-1",
    );
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: "user-1" },
    });
    expect(calls).toEqual(["record", "forget-ips", "reassign", "delete"]);
  });

  // GDPR erasure: unlinking the author alone would leave text that can
  // still identify them in the other member's conversation.
  it("erases the account's messages before it goes, then drops the conversations left empty", async () => {
    const { service, prisma, chat, conversations } = makeService();
    const calls: string[] = [];
    (chat.eraseAuthor as Mock).mockImplementation(async () => {
      calls.push("erase");
    });
    (prisma.user.delete as Mock).mockImplementation(async () => {
      calls.push("delete");
    });
    (conversations.purgeEmptyConversations as Mock).mockImplementation(
      async () => {
        calls.push("purge");
      },
    );

    await service.deleteAccount("user-1", "self", "Suppression demandée");

    expect(chat.eraseAuthor).toHaveBeenCalledWith("user-1");
    expect(calls).toEqual(["erase", "delete", "purge"]);
  });

  it("cuts every session before the account goes", async () => {
    const { service, prisma, auth } = makeService();
    const calls: string[] = [];
    (auth.revokeAllSessions as Mock).mockImplementation(async () => {
      calls.push("revoke");
    });
    (prisma.user.delete as Mock).mockImplementation(async () => {
      calls.push("delete");
    });

    await service.deleteAccount("user-1", "self", "Suppression demandée");

    expect(auth.revokeAllSessions).toHaveBeenCalledWith("user-1");
    expect(calls).toEqual(["revoke", "delete"]);
  });

  // Other members' notifications about the account go by the cascade on
  // Notification.actorId (account-deletion.e2e-spec.ts).
  it("drops the earlier versions of the account's reviews", async () => {
    const { service, prisma } = makeService();

    await service.deleteAccount("user-1", "self", "Suppression demandée");

    expect(prisma.reviewRevision.deleteMany).toHaveBeenCalledWith({
      where: { review: { userId: "user-1" } },
    });
  });

  it("strips what still identifies the person from the records kept", async () => {
    const { service, prisma } = makeService();

    await service.deleteAccount("user-1", "self", "Suppression demandée");

    // An email change logs "old → new"; a passkey or key name can be a name.
    expect(prisma.securityEvent.updateMany).toHaveBeenCalledWith({
      where: { userId: "user-1", type: { not: "USER_DELETED" } },
      data: { detail: null },
    });
    expect(prisma.invitation.updateMany).toHaveBeenCalledWith({
      where: { email: { equals: "alice@example.com", mode: "insensitive" } },
      data: { email: null },
    });
    // A summary or an error can quote an external profile (a Steam id…).
    expect(prisma.importRun.updateMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      data: { summary: null, error: null, details: Prisma.DbNull },
    });
  });

  it("confirms the deletion by email, once the account is gone", async () => {
    const { service, prisma, mail } = makeService();
    const calls: string[] = [];
    (prisma.user.delete as Mock).mockImplementation(async () => {
      calls.push("delete");
    });
    (mail.send as Mock).mockImplementation(async () => {
      calls.push("mail");
    });

    await service.deleteAccount("user-1", "self", "Suppression demandée");

    expect(mail.send).toHaveBeenCalledWith(
      "accountDeleted",
      { email: "alice@example.com", locale: "en" },
      "self",
    );
    expect(calls).toEqual(["delete", "mail"]);
  });
});
