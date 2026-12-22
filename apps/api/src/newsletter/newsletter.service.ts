import { ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import type { NewsletterSend } from "@prisma/client";
import type { MailTemplatePreviewResponseDto } from "../admin/dto/mail-template-preview-response.dto";
import { AppException } from "../common/app.exception";
import { randomToken } from "../common/crypto.util";
import { HTTP_TIMEOUT_MS } from "../common/http.util";
import { QUACKBACK_ORIGIN } from "../common/instance-defaults";
import { isUniqueViolation } from "../common/prisma-error.util";
import { MailService } from "../mail/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import { notSuspended } from "../users/suspension.util";
import { optOutOfNewsletter } from "../users/user-preferences.writer";
import { saveUserUrlToken } from "../users/user-url-token.writer";
import type { NewsletterSendResponseDto } from "./dto/newsletter-send-response.dto";

const QUACKBACK_CHANGELOG_API_URL = `${QUACKBACK_ORIGIN}/api/v1/changelog`;
/** Matches MailService's pool of newsletter connections. */
const SEND_CONCURRENCY = 5;
const MAX_FAILURES_IN_A_ROW = 10;

@Injectable()
export class NewsletterService {
  private readonly logger = new Logger(NewsletterService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Send history for the admin page, newest first. */
  async list(): Promise<NewsletterSendResponseDto[]> {
    const sends = await this.prisma.newsletterSend.findMany({
      orderBy: { sentAt: "desc" },
    });
    return sends.map(toDto);
  }

  /**
   * Reserves the send (idempotent — a retried webhook delivery for the same
   * Quackback entry is a no-op) then fires the emails without awaiting them,
   * so the webhook controller can respond within Quackback's 5s timeout.
   * Errors from the send itself are only logged; there's no request left to
   * fail by that point.
   */
  async handleChangelogPublished(
    quackbackChangelogId: string,
    title: string,
    contentPreview: string,
    contentHtml: string,
  ): Promise<void> {
    const reserved = await this.reserve(quackbackChangelogId, title);
    if (!reserved) return;

    void this.sendAndFinalize(
      reserved.id,
      quackbackChangelogId,
      title,
      contentPreview,
      contentHtml,
    ).catch((err) => {
      this.logger.error(
        `Newsletter send failed for changelog ${quackbackChangelogId}`,
        err,
      );
    });
  }

  private async reserve(
    quackbackChangelogId: string,
    title: string,
  ): Promise<NewsletterSend | null> {
    try {
      return await this.prisma.newsletterSend.create({
        data: { quackbackChangelogId, title },
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        return null;
      }

      throw err;
    }
  }

  private async sendAndFinalize(
    id: string,
    quackbackChangelogId: string,
    title: string,
    contentPreview: string,
    contentHtml: string,
  ): Promise<void> {
    const content = await this.resolveContent(
      quackbackChangelogId,
      contentPreview,
      contentHtml,
    );
    const recipients = await this.prisma.user.findMany({
      where: {
        preferences: { notifyNewsletter: true },
        ...notSuspended(),
      },
      select: {
        id: true,
        email: true,
        locale: true,
        urlTokens: { select: { newsletterUnsubscribeToken: true } },
      },
    });

    let sent = 0;
    let failed = 0;
    let failedInARow = 0;
    let next = 0;

    // A few at a time over pooled connections: all at once opened one SMTP
    // connection per member. A server failing every send in a row is down:
    // the rest would only fail too.
    const worker = async () => {
      while (next < recipients.length && failedInARow < MAX_FAILURES_IN_A_ROW) {
        const r = recipients[next++];
        const token = await this.getOrCreateUnsubscribeToken(
          r.id,
          r.urlTokens?.newsletterUnsubscribeToken ?? null,
        );
        const delivered = await this.mail.sendNewsletter(
          { email: r.email, locale: r.locale },
          title,
          content.preview,
          content.html,
          token,
        );

        if (delivered) {
          sent++;
          failedInARow = 0;
        } else {
          failed++;
          failedInARow++;
        }
      }
    };

    if (recipients.length > 0) {
      try {
        await Promise.all(Array.from({ length: SEND_CONCURRENCY }, worker));
      } finally {
        this.mail.closeBulkTransport();
      }
    }

    const interrupted = failedInARow >= MAX_FAILURES_IN_A_ROW;

    if (interrupted) {
      this.logger.error(
        `Newsletter ${id} stopped after ${MAX_FAILURES_IN_A_ROW} failures in a row (${sent} sent)`,
      );
    }

    await this.prisma.newsletterSend.update({
      where: { id },
      data: {
        recipientCount: sent,
        failedCount: failed,
        interrupted,
        contentPreview: content.preview,
        contentHtml: content.html || null,
      },
    });
  }

  /**
   * The email a send carried, rendered for Admin › Newsletter — without its
   * per-recipient unsubscribe token. A send older than the stored content
   * is fetched back from Quackback (needs QUACKBACK_API_KEY).
   */
  async preview(
    id: string,
    locale: string,
  ): Promise<MailTemplatePreviewResponseDto> {
    const send = await this.prisma.newsletterSend.findUnique({
      where: { id },
    });

    if (!send) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NewsletterSendNotFound,
      );
    }

    const content =
      send.contentPreview !== null
        ? { preview: send.contentPreview, html: send.contentHtml ?? "" }
        : await this.resolveContent(send.quackbackChangelogId, "", "");
    return this.mail.renderNewsletterPreview(
      locale,
      send.title,
      content.preview,
      content.html,
    );
  }

  private async resolveContent(
    changelogId: string,
    contentPreview: string,
    contentHtml: string,
  ): Promise<{ preview: string; html: string }> {
    if (contentHtml) {
      return { preview: contentPreview, html: contentHtml };
    }

    const apiKey = process.env.QUACKBACK_API_KEY;

    if (!apiKey) {
      this.logger.warn(
        `Quackback did not include the full content for ${changelogId}, and QUACKBACK_API_KEY is not configured`,
      );
      return { preview: contentPreview, html: contentHtml };
    }

    try {
      const response = await fetch(
        `${QUACKBACK_CHANGELOG_API_URL}/${encodeURIComponent(changelogId)}`,
        {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
        },
      );

      if (!response.ok) {
        throw new Error(`Quackback returned HTTP ${response.status}`);
      }

      const payload: unknown = await response.json();
      const content = (payload as { data?: { content?: unknown } }).data
        ?.content;

      if (typeof content !== "string" || !content) {
        throw new Error("Quackback returned no changelog content");
      }

      return { preview: content, html: contentHtml };
    } catch (err) {
      this.logger.warn(
        `Could not load the complete Quackback changelog ${changelogId}: ${err instanceof Error ? err.message : "unknown error"}`,
      );
      return { preview: contentPreview, html: contentHtml };
    }
  }

  /**
   * Stable per-user unsubscribe token, generated once and reused in every
   * newsletter this account ever receives — not one token per send, which
   * would grow the table without bound as the newsletter goes out
   * repeatedly (see UserUrlToken.newsletterUnsubscribeToken).
   */
  private async getOrCreateUnsubscribeToken(
    userId: string,
    existing: string | null,
  ): Promise<string> {
    if (existing) return existing;

    const token = randomToken(32, "hex");
    await saveUserUrlToken(
      this.prisma,
      userId,
      "newsletterUnsubscribeToken",
      token,
    );
    return token;
  }

  /** Consumes a one-click unsubscribe link from a newsletter email footer — no login required. */
  async unsubscribe(token: string): Promise<void> {
    const user = await this.prisma.userUrlToken.findUnique({
      where: { newsletterUnsubscribeToken: token },
      select: { userId: true },
    });

    if (!user) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.NewsletterInvalidUnsubscribeLink,
        undefined,
        "Invalid unsubscribe link",
      );
    }

    await optOutOfNewsletter(this.prisma, user.userId);
  }
}

function toDto(entry: NewsletterSend): NewsletterSendResponseDto {
  return {
    id: entry.id,
    quackbackChangelogId: entry.quackbackChangelogId,
    title: entry.title,
    recipientCount: entry.recipientCount,
    failedCount: entry.failedCount,
    interrupted: entry.interrupted,
    sentAt: entry.sentAt.toISOString(),
  };
}
