import { ErrorCode, FeatureFlag } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer, { Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { AppException } from "../common/app.exception";
import { resolveCopyLocale } from "../common/copy-locale.util";
import { configuredSupportAddress } from "../common/instance-defaults";
import { primaryWebOrigin } from "../common/web-origin.util";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import {
  instanceSetting,
  selfHostSetting,
} from "../instance-settings/instance-settings.store";
import { QuotaTrackerService } from "../quota/quota-tracker.service";
import { mailGallery } from "./mail-gallery";
import { MailLayout, type MailLayoutConfig } from "./mail-layout";
import { MailLayoutV2 } from "./mail-layout-v2";
import {
  MAIL_TEMPLATES,
  renderMail,
  type MailTemplateKey,
  type MailTemplateParams,
} from "./mail-templates";
import type {
  AccessibilityReport,
  MailRecipient,
  MailTemplateInfo,
  SendArgs,
  TemplateBody,
} from "./mail.types";

/**
 * Waits before each retry of a temporary failure. Kept short: a code the user
 * is waiting on still arrives within seconds, and a timeout (already 20 s of
 * waiting) is never retried.
 */
const RETRY_DELAYS_MS = [1000, 3000];

/**
 * Notices that ask the member to answer: the sender may be a no-reply address,
 * even where no support mailbox is configured.
 */
const REPLY_TO_SUPPORT: ReadonlySet<MailTemplateKey> = new Set([
  "accountDeletionCancelled",
  "moderationDecision",
]);

function isTemplateKey(key: string): key is MailTemplateKey {
  return Object.hasOwn(MAIL_TEMPLATES, key);
}

/** What a failed send leaves to report: no address, no server text. */
export interface MailDeliveryFailure {
  code?: string;
  responseCode?: number;
}

/** A failure another attempt may get past: the connection, or an SMTP 4xx. */
function isTemporary({ code, responseCode }: MailDeliveryFailure): boolean {
  if (code === "ETIMEDOUT") return false;
  if (responseCode !== undefined)
    return responseCode >= 400 && responseCode < 500;
  return code === "ECONNECTION" || code === "ESOCKET" || code === "EDNS";
}

/** The server took the message but not that address: nothing an operator can fix. */
function isRecipientRefusal({ responseCode }: MailDeliveryFailure): boolean {
  return (
    responseCode !== undefined && responseCode >= 550 && responseCode <= 553
  );
}

/** `support@example.com` from `Name <support@example.com>` (or a bare address). */
function bareAddress(from: string): string {
  return /<([^>]+)>/.exec(from)?.[1]?.trim() ?? from.trim();
}

@Injectable()
export class MailService {
  /** Most recent SMTP verification failure, consumed by the admin health probe. */
  lastVerificationError: string | undefined;

  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly smtpOptions: SMTPTransport.Options | null;
  /** The newsletter's pooled connections, opened by its first email. */
  private bulkTransporter: Transporter | null = null;
  private readonly failureListeners: ((
    failure: MailDeliveryFailure,
  ) => void)[] = [];

  private readonly from: string;
  private readonly webOrigin: string;
  /** Reads the env vars the admin page's settings give way to. */
  private readonly config = new ConfigService();
  /** Header, footer, buttons and links every template is drawn with. */
  private readonly layout: MailLayout;
  private readonly layoutConfig: MailLayoutConfig;
  /** The admin preview/test-send gallery, keyed by template. */
  private readonly gallery: ReturnType<typeof mailGallery>;

  constructor(
    private readonly quota: QuotaTrackerService,
    private readonly flags: FeatureFlagsService,
  ) {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } =
      process.env;
    const webOrigin = primaryWebOrigin(process.env.WEB_ORIGIN);
    this.from =
      SMTP_FROM?.trim() || `Loomkeep <noreply@${new URL(webOrigin).hostname}>`;
    this.webOrigin = webOrigin;
    const supportAddress = () => this.supportAddress;
    const instanceName = () => selfHostSetting(this.config, "instanceName");
    this.layoutConfig = {
      webOrigin,
      get supportAddress() {
        return supportAddress();
      },
      get instanceName() {
        return instanceName();
      },
      publicApiUrl: (process.env.PUBLIC_API_URL || `${webOrigin}/api`).replace(
        /\/$/,
        "",
      ),
      umamiLinksBaseUrl: process.env.UMAMI_LINKS_BASE_URL || undefined,
    };
    this.layout = new MailLayout(this.layoutConfig);
    this.gallery = mailGallery(webOrigin);

    if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
      const port = Number(SMTP_PORT ?? 587);
      const secure = port === 465;
      this.smtpOptions = {
        host: SMTP_HOST,
        port,
        secure,
        // Without it, someone on the path who strips the server's STARTTLS
        // offer gets the SMTP password and every reset link in clear. Only a
        // relay on the same host or network may opt out.
        requireTLS: !secure && process.env.SMTP_REQUIRE_TLS !== "false",
        // Password reset, email change and MFA codes wait on the send:
        // nodemailer's own defaults would hold them for minutes.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
      };
      this.transporter = nodemailer.createTransport(this.smtpOptions);

      if (!this.replyTo) {
        this.logger.warn(
          `MAIL_SUPPORT_ADDRESS not set — contact links in emails use the sender (${this.supportAddress})`,
        );
      }
    } else {
      // Self-host without SMTP configured: mail is a no-op, the rest of the
      // app still works (mirrors PushService's VAPID-less fallback).
      this.transporter = null;
      this.smtpOptions = null;
      this.logger.warn("SMTP not configured — outgoing email is disabled");
    }
  }

  /** Whether SMTP credentials are present (outgoing email is enabled). */
  /** Default Reply-To: the configured support mailbox, if there is one. */
  private get replyTo(): string | undefined {
    return configuredSupportAddress(
      instanceSetting(this.config, "supportEmail"),
      this.webOrigin,
    );
  }

  // Without a support mailbox, contact links point at the instance's own
  // sender and replies go to it (no Reply-To): never to Loomkeep's.
  private get supportAddress(): string {
    return this.replyTo ?? bareAddress(this.from);
  }

  isConfigured(): boolean {
    return this.transporter !== null;
  }

  /**
   * Opens (and closes) an SMTP connection to check the relay is reachable and
   * the credentials are accepted. Returns `false` on any failure rather than
   * throwing — the admin status page treats it as "down".
   */
  async verifyConnection(): Promise<boolean> {
    this.lastVerificationError = undefined;
    if (!this.transporter) return false;

    try {
      await this.transporter.verify();
      return true;
    } catch (error) {
      this.lastVerificationError =
        error instanceof Error ? error.message : String(error);
      this.logger.warn(`SMTP verify failed: ${String(error)}`);
      return false;
    }
  }

  /** Every template available in the admin preview/test-send gallery, with its editable fields. */
  listTemplates(): MailTemplateInfo[] {
    return Object.entries(this.gallery).map(([key, { label, fields }]) => ({
      key,
      label,
      fields,
    }));
  }

  /**
   * Renders one template for admin preview (never sent). `overrides` replaces
   * a field's default sample value when present and non-empty — lets the
   * admin test edge cases (long text, special characters) without touching code.
   */
  renderTemplatePreview(
    key: string,
    locale: string = "fr",
    overrides?: Record<string, string>,
    /** Whose emails it should look like: the V2's on some accounts. */
    viewer?: string,
  ): TemplateBody | null {
    if (!isTemplateKey(key)) return null;
    return renderMail(
      key,
      viewer ? this.layoutFor({ email: viewer, locale }) : this.layout,
      resolveCopyLocale(locale),
      this.sampleParams(key, overrides),
    );
  }

  /** A newsletter as it went out, minus its per-recipient unsubscribe link. */
  renderNewsletterPreview(
    locale: string,
    title: string,
    contentPreview: string,
    contentHtml: string,
  ): TemplateBody {
    return renderMail("newsletter", this.layout, resolveCopyLocale(locale), [
      title,
      contentPreview,
      contentHtml,
      "preview-token",
    ]);
  }

  /** Sends one template, rendered with the same (possibly overridden) sample data as the preview, to `to`. */
  async sendTemplateTest(
    key: string,
    recipient: MailRecipient,
    overrides?: Record<string, string>,
  ): Promise<boolean> {
    if (!isTemplateKey(key)) return false;
    // Not `send`: a test keeps the default Reply-To whatever the template.
    await this.deliver({
      to: recipient.email,
      ...renderMail(
        key,
        this.layoutFor(recipient),
        resolveCopyLocale(recipient.locale),
        this.sampleParams(key, overrides),
      ),
    });
    return true;
  }

  private sampleParams<K extends MailTemplateKey>(
    key: K,
    overrides?: Record<string, string>,
  ): MailTemplateParams<K> {
    const { fields, params } = this.gallery[key];
    return params(
      Object.fromEntries(
        fields.map((field) => [
          field.key,
          overrides?.[field.key] || field.default,
        ]),
      ),
    );
  }

  /**
   * Subscribes to sends that failed for good on the server's side, not over
   * one refused address. A subscription rather than an injected alert
   * service: the alert module sends its own emails through this service.
   */
  onDeliveryFailed(listener: (failure: MailDeliveryFailure) => void): void {
    this.failureListeners.push(listener);
  }

  /** Resolves false when the email didn't go out (no SMTP, or it failed). */
  async send<K extends MailTemplateKey>(
    template: K,
    recipient: MailRecipient,
    ...params: MailTemplateParams<K>
  ): Promise<boolean> {
    return this.deliver(this.compose(template, recipient, params));
  }

  /**
   * For an email the user is waiting on: a configured server that couldn't
   * take it is an error they see, so they can try again. Without SMTP the
   * instance never sends any, and nothing changes. Not for an answer that must
   * stay the same whether or not the address has an account ("forgot
   * password", sign-up).
   */
  async sendRequired<K extends MailTemplateKey>(
    template: K,
    recipient: MailRecipient,
    ...params: MailTemplateParams<K>
  ): Promise<void> {
    if (
      this.transporter &&
      !(await this.deliver(this.compose(template, recipient, params)))
    ) {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.MailSendFailed,
      );
    }
  }

  private compose<K extends MailTemplateKey>(
    template: K,
    recipient: MailRecipient,
    params: MailTemplateParams<K>,
  ): SendArgs {
    return {
      to: recipient.email,
      ...(REPLY_TO_SUPPORT.has(template)
        ? { replyTo: this.supportAddress }
        : {}),
      ...renderMail(
        template,
        this.layoutFor(recipient),
        resolveCopyLocale(recipient.locale),
        params,
      ),
    };
  }

  /** The redesigned emails go to the accounts that have the V2. */
  private layoutFor({ email, timezone }: MailRecipient): MailLayout {
    // Unleash compares the listed emails case-sensitively.
    const v2 = this.flags.isEnabled(FeatureFlag.UI_V2, false, {
      email: email.toLowerCase(),
    });
    return v2 ? new MailLayoutV2(this.layoutConfig, timezone) : this.layout;
  }

  /** Whether the instance has a mailbox for visitors to write to, and a relay to reach it. */
  canReceiveContact(): boolean {
    return this.transporter !== null && this.replyTo !== undefined;
  }

  /**
   * Forwards a barrier reported on the accessibility statement to the
   * instance's support mailbox. The visitor's address only goes in Reply-To:
   * the sender stays the instance's own, so nobody can mail as someone else.
   */
  async sendAccessibilityReport(
    report: AccessibilityReport,
    locale: string,
  ): Promise<boolean> {
    if (!this.replyTo) return false;
    return this.deliver({
      to: this.replyTo,
      replyTo: report.email,
      ...renderMail(
        "accessibilityReport",
        this.layout,
        resolveCopyLocale(locale),
        [report],
      ),
    });
  }

  /** Release newsletter — sent automatically when a changelog entry is published on Quackback (see NewsletterService). */
  async sendNewsletter(
    recipient: MailRecipient,
    ...params: MailTemplateParams<"newsletter">
  ): Promise<boolean> {
    if (!this.bulkTransporter && this.smtpOptions) {
      // NewsletterService sends five at a time: as many reused connections,
      // rather than one opened and closed per member.
      this.bulkTransporter = nodemailer.createTransport({
        ...this.smtpOptions,
        pool: true,
        maxConnections: 5,
      });
    }

    return this.deliver(
      this.compose("newsletter", recipient, params),
      this.bulkTransporter,
    );
  }

  /** Ends a newsletter's pooled connections; the next one opens new ones. */
  closeBulkTransport(): void {
    this.bulkTransporter?.close();
    this.bulkTransporter = null;
  }

  private async deliver(
    { to, subject, text, html, replyTo, headers }: SendArgs,
    transporter = this.transporter,
  ): Promise<boolean> {
    if (!transporter) return false;

    for (let attempt = 0; ; attempt++) {
      try {
        this.quota.record("smtp");
        await transporter.sendMail({
          from: this.from,
          to,
          subject,
          text,
          html,
          ...((replyTo ?? this.replyTo)
            ? { replyTo: replyTo ?? this.replyTo }
            : {}),
          ...(headers ? { headers } : {}),
        });
        return true;
      } catch (err) {
        // Neither the recipient nor the SMTP server's text, which usually
        // quotes the address: logs are kept 30 days and reach GlitchTip.
        const { code, responseCode } = err as MailDeliveryFailure;
        const failure = { code, responseCode };

        if (isTemporary(failure) && attempt < RETRY_DELAYS_MS.length) {
          await new Promise((resolve) =>
            setTimeout(resolve, RETRY_DELAYS_MS[attempt]),
          );
          continue;
        }

        this.logger.error(
          `Failed to send "${subject}" (${code ?? "unknown"}${responseCode ? ` ${responseCode}` : ""})`,
        );

        if (!isRecipientRefusal(failure)) {
          for (const listener of this.failureListeners) listener(failure);
        }

        return false;
      }
    }
  }
}
