import { ErrorCode } from "@loomkeep/shared/catalog";
import { vi, type Mock } from "vitest";
import type { MailService } from "../mail/mail.service";
import type { PrismaService } from "../prisma/prisma.service";
import { uniqueConstraintError } from "../test-utils/prisma-errors";
import { NewsletterService } from "./newsletter.service";

describe("NewsletterService.handleChangelogPublished", () => {
  function makeService(
    recipients: {
      id: string;
      email: string;
      locale: string;
      urlTokens: { newsletterUnsubscribeToken: string | null } | null;
    }[] = [
      {
        id: "user_1",
        email: "a@example.com",
        locale: "en",
        urlTokens: null,
      },
    ],
  ) {
    const prisma = {
      newsletterSend: {
        create: vi.fn(),
        update: vi.fn(),
      },
      user: {
        findMany: vi.fn().mockResolvedValue(recipients),
      },
      userUrlToken: { upsert: vi.fn() },
    } as unknown as PrismaService;
    const mail = {
      sendNewsletter: vi.fn().mockResolvedValue(true),
      closeBulkTransport: vi.fn(),
    } as unknown as MailService;
    const service = new NewsletterService(prisma, mail);
    return { service, prisma, mail };
  }

  const audience = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: `user_${i}`,
      email: `u${i}@example.com`,
      locale: "en",
      urlTokens: { newsletterUnsubscribeToken: `token_${i}` },
    }));

  async function publish(service: NewsletterService) {
    await service.handleChangelogPublished(
      "changelog_1",
      "Loomkeep 1.3.0",
      "content",
      "<p>content</p>",
    );
  }

  it("sends five at a time and records what was sent and what failed", async () => {
    const { service, prisma, mail } = makeService(audience(12));
    (prisma.newsletterSend.create as Mock).mockResolvedValue({ id: "send_1" });
    let inFlight = 0;
    let maxInFlight = 0;
    (mail.sendNewsletter as Mock).mockImplementation(
      async (recipient: { email: string }) => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 1));
        inFlight--;
        return !["u3@example.com", "u7@example.com"].includes(recipient.email);
      },
    );

    await publish(service);
    await vi.waitFor(() =>
      expect(prisma.newsletterSend.update).toHaveBeenCalled(),
    );

    expect(maxInFlight).toBe(5);
    expect(mail.sendNewsletter).toHaveBeenCalledTimes(12);
    expect(prisma.newsletterSend.update).toHaveBeenCalledWith({
      where: { id: "send_1" },
      data: expect.objectContaining({
        recipientCount: 10,
        failedCount: 2,
        interrupted: false,
      }),
    });
    expect(mail.closeBulkTransport).toHaveBeenCalled();
  });

  it("stops after ten failures in a row, the mail server being down", async () => {
    const { service, prisma, mail } = makeService(audience(40));
    (prisma.newsletterSend.create as Mock).mockResolvedValue({ id: "send_1" });
    (mail.sendNewsletter as Mock).mockResolvedValue(false);

    await publish(service);
    await vi.waitFor(() =>
      expect(prisma.newsletterSend.update).toHaveBeenCalled(),
    );

    const attempts = (mail.sendNewsletter as Mock).mock.calls.length;
    expect(attempts).toBeGreaterThanOrEqual(10);
    expect(attempts).toBeLessThan(15);
    expect(prisma.newsletterSend.update).toHaveBeenCalledWith({
      where: { id: "send_1" },
      data: expect.objectContaining({
        recipientCount: 0,
        failedCount: attempts,
        interrupted: true,
      }),
    });
  });

  it("reserves the send, then sends and finalizes it, minting an unsubscribe token for a recipient who doesn't have one yet", async () => {
    const { service, prisma, mail } = makeService();
    (prisma.newsletterSend.create as Mock).mockResolvedValue({
      id: "send_1",
    });

    await service.handleChangelogPublished(
      "changelog_1",
      "Loomkeep 1.3.0",
      "content",
      "<p>content</p>",
    );
    // The send itself is fired without awaiting (see NewsletterService docs).
    await new Promise((resolve) => setImmediate(resolve));

    expect(prisma.newsletterSend.create).toHaveBeenCalledWith({
      data: { quackbackChangelogId: "changelog_1", title: "Loomkeep 1.3.0" },
    });
    expect(prisma.userUrlToken.upsert).toHaveBeenCalledWith({
      where: { userId: "user_1" },
      create: {
        userId: "user_1",
        newsletterUnsubscribeToken: expect.any(String),
      },
      update: { newsletterUnsubscribeToken: expect.any(String) },
    });
    expect(mail.sendNewsletter).toHaveBeenCalledWith(
      { email: "a@example.com", locale: "en" },
      "Loomkeep 1.3.0",
      "content",
      "<p>content</p>",
      expect.any(String),
    );
    expect(prisma.newsletterSend.update).toHaveBeenCalledWith({
      where: { id: "send_1" },
      data: {
        recipientCount: 1,
        failedCount: 0,
        interrupted: false,
        contentPreview: "content",
        contentHtml: "<p>content</p>",
      },
    });
  });

  it("reuses an existing unsubscribe token instead of minting a new one", async () => {
    const { service, prisma, mail } = makeService([
      {
        id: "user_1",
        email: "a@example.com",
        locale: "en",
        urlTokens: { newsletterUnsubscribeToken: "existing-token" },
      },
    ]);
    (prisma.newsletterSend.create as Mock).mockResolvedValue({
      id: "send_1",
    });

    await service.handleChangelogPublished(
      "changelog_1",
      "Loomkeep 1.3.0",
      "content",
      "<p>content</p>",
    );
    await new Promise((resolve) => setImmediate(resolve));

    expect(prisma.userUrlToken.upsert).not.toHaveBeenCalled();
    expect(mail.sendNewsletter).toHaveBeenCalledWith(
      { email: "a@example.com", locale: "en" },
      "Loomkeep 1.3.0",
      "content",
      "<p>content</p>",
      "existing-token",
    );
  });

  it("loads the complete changelog when Quackback only sends its preview", async () => {
    const { service, prisma, mail } = makeService();
    (prisma.newsletterSend.create as Mock).mockResolvedValue({
      id: "send_1",
    });
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockResolvedValue({
        data: { content: "## :sparkles: New\n\n- The complete release note" },
      }),
    });
    const previousApiKey = process.env.QUACKBACK_API_KEY;
    process.env.QUACKBACK_API_KEY = "quackback-api-key";
    vi.stubGlobal("fetch", fetch);

    try {
      await service.handleChangelogPublished(
        "changelog_1",
        "Loomkeep 1.8.0",
        "Only the preview",
        "",
      );
      await new Promise((resolve) => setImmediate(resolve));

      expect(fetch).toHaveBeenCalledWith(
        "https://feedback.loomkeep.app/api/v1/changelog/changelog_1",
        {
          headers: { Authorization: "Bearer quackback-api-key" },
          signal: expect.any(AbortSignal),
        },
      );
      expect(mail.sendNewsletter).toHaveBeenCalledWith(
        { email: "a@example.com", locale: "en" },
        "Loomkeep 1.8.0",
        "## :sparkles: New\n\n- The complete release note",
        "",
        expect.any(String),
      );
    } finally {
      vi.unstubAllGlobals();

      if (previousApiKey === undefined) {
        delete process.env.QUACKBACK_API_KEY;
      } else {
        process.env.QUACKBACK_API_KEY = previousApiKey;
      }
    }
  });

  it("is a no-op when the changelog entry was already reserved (retried webhook delivery)", async () => {
    const { service, prisma, mail } = makeService();
    (prisma.newsletterSend.create as Mock).mockRejectedValue(
      uniqueConstraintError(),
    );

    await service.handleChangelogPublished(
      "changelog_1",
      "Loomkeep 1.3.0",
      "content",
      "<p>content</p>",
    );
    await new Promise((resolve) => setImmediate(resolve));

    expect(mail.sendNewsletter).not.toHaveBeenCalled();
    expect(prisma.newsletterSend.update).not.toHaveBeenCalled();
  });

  it("propagates unexpected errors from the reserve step", async () => {
    const { service, prisma } = makeService();
    (prisma.newsletterSend.create as Mock).mockRejectedValue(
      new Error("db down"),
    );

    await expect(
      service.handleChangelogPublished(
        "changelog_1",
        "Loomkeep 1.3.0",
        "content",
        "<p>content</p>",
      ),
    ).rejects.toThrow("db down");
  });
});

describe("NewsletterService.unsubscribe", () => {
  function makeService() {
    const prisma = {
      userPreferences: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      userConsent: { upsert: vi.fn() },
      userUrlToken: { findUnique: vi.fn() },
    } as unknown as PrismaService;
    const mail = {} as unknown as MailService;
    const service = new NewsletterService(prisma, mail);
    return { service, prisma };
  }

  it("flips notifyNewsletter off for the user matching the token", async () => {
    const { service, prisma } = makeService();
    (prisma.userUrlToken.findUnique as Mock).mockResolvedValue({
      userId: "user_1",
    });

    await service.unsubscribe("stable-token");

    expect(prisma.userUrlToken.findUnique).toHaveBeenCalledWith({
      where: { newsletterUnsubscribeToken: "stable-token" },
      select: { userId: true },
    });
    expect(prisma.userPreferences.updateMany).toHaveBeenCalledWith({
      where: { userId: "user_1", notifyNewsletter: true },
      data: { notifyNewsletter: false },
    });
    expect(prisma.userConsent.upsert).toHaveBeenCalledWith({
      where: { userId: "user_1" },
      create: { userId: "user_1", newsletterOptOutAt: expect.any(Date) },
      update: { newsletterOptOutAt: expect.any(Date) },
    });
  });

  it("keeps the first opt-out date when the link is used again", async () => {
    const { service, prisma } = makeService();
    (prisma.userUrlToken.findUnique as Mock).mockResolvedValue({
      userId: "user_1",
    });
    (prisma.userPreferences.updateMany as Mock).mockResolvedValue({ count: 0 });

    await service.unsubscribe("stable-token");

    expect(prisma.userConsent.upsert).not.toHaveBeenCalled();
  });

  it("rejects an unknown token", async () => {
    const { service, prisma } = makeService();
    (prisma.userUrlToken.findUnique as Mock).mockResolvedValue(null);

    await expect(service.unsubscribe("bogus")).rejects.toThrow(
      "Invalid unsubscribe link",
    );
    expect(prisma.userPreferences.updateMany).not.toHaveBeenCalled();
  });
});

describe("NewsletterService.preview", () => {
  function makeService(send: unknown) {
    const prisma = {
      newsletterSend: { findUnique: vi.fn().mockResolvedValue(send) },
    } as unknown as PrismaService;
    const rendered = { subject: "s", html: "<p>h</p>", text: "t" };
    const mail = {
      renderNewsletterPreview: vi.fn().mockReturnValue(rendered),
    } as unknown as MailService;
    return { service: new NewsletterService(prisma, mail), mail, rendered };
  }

  it("renders the content stored with the send", async () => {
    const { service, mail, rendered } = makeService({
      quackbackChangelogId: "changelog_1",
      title: "Loomkeep 1.11.0",
      contentPreview: "## New",
      contentHtml: "<h2>New</h2>",
    });

    await expect(service.preview("send_1", "fr")).resolves.toBe(rendered);
    expect(mail.renderNewsletterPreview).toHaveBeenCalledWith(
      "fr",
      "Loomkeep 1.11.0",
      "## New",
      "<h2>New</h2>",
    );
  });

  it("404s on an unknown send", async () => {
    const { service } = makeService(null);

    await expect(service.preview("nope", "fr")).rejects.toMatchObject({
      code: ErrorCode.NewsletterSendNotFound,
    });
  });
});
