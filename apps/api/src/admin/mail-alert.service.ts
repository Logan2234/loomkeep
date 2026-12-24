import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import * as Sentry from "@sentry/node";
import { HOUR_MS } from "../common/date.util";
import { type MailDeliveryFailure, MailService } from "../mail/mail.service";
import { AdminAlertService } from "../notifications/admin-alert.service";

/** While the mail server stays down, every send fails: one alert an hour. */
const ALERT_INTERVAL_MS = HOUR_MS;

/**
 * Warns the operators when an email fails for good on the server's side (a
 * refused address doesn't count): a push to every admin and a GlitchTip
 * event, never an email, which would meet the same server.
 */
@Injectable()
export class MailAlertService implements OnModuleInit {
  private readonly logger = new Logger(MailAlertService.name);
  private lastAlertAt: number | null = null;

  constructor(
    private readonly mail: MailService,
    private readonly adminAlerts: AdminAlertService,
  ) {}

  onModuleInit(): void {
    this.mail.onDeliveryFailed((failure) => this.alert(failure));
  }

  private alert({ code, responseCode }: MailDeliveryFailure): void {
    const now = Date.now();
    if (this.lastAlertAt !== null && now - this.lastAlertAt < ALERT_INTERVAL_MS)
      return;
    this.lastAlertAt = now;

    Sentry.captureMessage(
      `Email delivery failing (${code ?? "unknown"}${responseCode ? ` ${responseCode}` : ""})`,
      { level: "error", tags: { smtpCode: code ?? "unknown" } },
    );
    this.adminAlerts
      .notify("ADMIN_MAIL_FAILED", {
        email: async () => undefined,
        push: (copy) => ({
          ...copy.adminAlerts.mailFailed(),
          url: "/app/admin/services",
        }),
      })
      .catch((err: unknown) =>
        this.logger.error("Mail failure alert failed", err),
      );
  }
}
