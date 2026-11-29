import type { PagedResult } from "@loomkeep/shared/contracts";
import type { SecurityEventType } from "@loomkeep/shared/enums";
import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { AdminSecuritySummaryResponseDto } from "../admin/dto/admin-security-summary-response.dto";
import type { SecurityEventResponseDto } from "../admin/dto/security-event-response.dto";
import { sinceDaysAgo } from "../common/date.util";
import {
  parsePageQuery,
  toPagedResult,
  type ParsedPage,
} from "../common/pagination.util";
import { currentRequest } from "../common/request-context";
import { JOB_KEYS } from "../jobs/job-keys";
import { JobRunService, type JobSkipped } from "../jobs/job-run.service";
import {
  SECURITY_ALERT_EVENTS,
  type SecurityAlertEvent,
} from "../mail/mail.i18n";
import { MailService } from "../mail/mail.service";
import { PrismaService } from "../prisma/prisma.service";
import type { AccountSecurityEventResponseDto } from "./dto/account-security-event-response.dto";
import { rankFailedTargets } from "./login-failure.util";

/** Default events per page on the admin "Sécurité" list. */
export const SECURITY_EVENT_PAGE_SIZE = 50;

/** Window the "most targeted identifiers" ranking looks back over, in days. */
const TARGETS_WINDOW_DAYS = 7;

/** How long an event is kept, for the account owner and the admin alike. */
const RETENTION_DAYS = 365;

/** A lock emails at most once per this window: an attacker retrying mustn't flood the inbox. */
const LOCKED_ALERT_WINDOW_MS = 60 * 60 * 1000;

export interface RecordSecurityEventParams {
  type: SecurityEventType;
  /** Null when the account is unknown (e.g. a LOGIN_FAILED against an unregistered identifier). */
  userId?: string | null;
  /** Only meaningful for LOGIN_FAILED (the string actually typed) — every other type derives its display email from userId at read time, so pass nothing. */
  identifier?: string;
  detail?: string;
  /** Defaults to the current request's, like the IP. */
  userAgent?: string;
}

export interface ListSecurityEventsParams {
  type?: SecurityEventType;
  /** Matches either the stored identifier (LOGIN_FAILED) or the linked account's current email. */
  identifier?: string;
  page?: ParsedPage;
}

interface SecurityPurgeCounts {
  events: number;
  credentials: number;
}

@Injectable()
export class SecurityEventService {
  private readonly logger = new Logger(SecurityEventService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly jobRuns: JobRunService,
  ) {}

  async record(params: RecordSecurityEventParams): Promise<Date> {
    const occurredAt = new Date();
    const request = currentRequest();
    const alert = params.userId
      ? await this.alertFor(params.type, params.userId)
      : null;

    await this.prisma.securityEvent.create({
      data: {
        createdAt: occurredAt,
        type: params.type,
        userId: params.userId ?? null,
        identifier: params.identifier,
        detail: params.detail,
        userAgent: params.userAgent ?? request?.userAgent,
        ip: request?.ip,
      },
    });

    if (alert)
      await this.mail.sendSecurityAlert(
        alert.recipient,
        alert.event,
        occurredAt,
      );
    return occurredAt;
  }

  /**
   * Whom to email about this event, if anyone. Changes to how the account
   * signs in reach its owner by email, the one channel an intruder holding
   * the session can't dismiss. Checked before the event is written, so the
   * once-an-hour limit doesn't count the event itself.
   */
  private async alertFor(
    type: SecurityEventType,
    userId: string,
  ): Promise<{
    recipient: { email: string; locale: string };
    event: SecurityAlertEvent;
  } | null> {
    const event = SECURITY_ALERT_EVENTS.find((e) => e === type);
    if (!event) return null;

    if (event === "MFA_CHALLENGE_LOCKED" || event === "REAUTH_LOCKED") {
      const recent = await this.prisma.securityEvent.count({
        where: {
          userId,
          type: event,
          createdAt: { gt: new Date(Date.now() - LOCKED_ALERT_WINDOW_MS) },
        },
      });
      if (recent > 0) return null;
    }

    const recipient = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, locale: true },
    });
    return recipient ? { recipient, event } : null;
  }

  /**
   * The account's own trail, most recent first. USER_DELETED is left out: it
   * can only ever be read by someone else, the account being gone.
   */
  async listForAccount(
    userId: string,
    page: ParsedPage,
  ): Promise<PagedResult<AccountSecurityEventResponseDto>> {
    const { skip, take, limit } = page;
    const rows = await this.prisma.securityEvent.findMany({
      where: { userId, type: { not: "USER_DELETED" } },
      orderBy: { createdAt: "desc" },
      skip,
      take: take + 1,
    });

    const { items: pageRows, hasMore } = toPagedResult(rows, limit);
    return {
      hasMore,
      items: pageRows.map((e) => ({
        id: e.id,
        type: e.type as SecurityEventType,
        detail: e.detail,
        ip: e.ip,
        userAgent: e.userAgent,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Called just before an account is deleted: its trail survives, anonymised
   * (see SecurityEvent), so the addresses go too. Failed logins keep theirs —
   * the privacy policy keeps them for abuse prevention, whatever the account.
   */
  async forgetIps(userId: string): Promise<void> {
    await this.prisma.securityEvent.updateMany({
      where: { userId, type: { not: "LOGIN_FAILED" } },
      data: { ip: null },
    });
  }

  /**
   * Through JobRunService like every other job: a retention purge that
   * fails must show in Admin › Jobs and Healthchecks, not only in a log.
   */
  @Cron(CronExpression.EVERY_DAY_AT_6AM, { name: JOB_KEYS.SECURITY_PURGE })
  runPurgeJob(): Promise<SecurityPurgeCounts | JobSkipped> {
    return this.jobRuns.record(
      JOB_KEYS.SECURITY_PURGE,
      () => this.purgeExpired(),
      ({ events, credentials }) =>
        `${events} security event(s), ${credentials} expired credential(s) purged`,
    );
  }

  async purgeExpired(now = new Date()): Promise<SecurityPurgeCounts> {
    const { count } = await this.prisma.securityEvent.deleteMany({
      where: { createdAt: { lt: sinceDaysAgo(now, RETENTION_DAYS) } },
    });

    if (count > 0) this.logger.log(`Purged ${count} expired security events`);

    return {
      events: count,
      credentials: await this.purgeExpiredCredentials(now),
    };
  }

  /**
   * The one-time secrets an authentication flow leaves behind when it is
   * never finished: a login whose second factor was abandoned, a passkey
   * prompt dismissed (`webauthn/login-options` is public, so anyone can
   * create these), a reset or verification link never clicked, an email
   * change never confirmed. Each flow deletes its own row on success, but
   * nothing else ever did once it expired, so they piled up for good. Also
   * the consumed refresh tokens kept for reuse detection, which only matter
   * until the session they belonged to would have expired.
   */
  private async purgeExpiredCredentials(now: Date): Promise<number> {
    const expired = { expiresAt: { lt: now } };
    const counts = await this.prisma.$transaction([
      this.prisma.mfaLoginChallenge.deleteMany({ where: expired }),
      this.prisma.webauthnChallenge.deleteMany({ where: expired }),
      this.prisma.userToken.deleteMany({ where: expired }),
      this.prisma.emailChangeRequest.deleteMany({ where: expired }),
      this.prisma.consumedRefreshToken.deleteMany({ where: expired }),
    ]);
    const total = counts.reduce((sum, { count }) => sum + count, 0);

    if (total > 0) {
      this.logger.log(`Purged ${total} expired authentication challenges`);
    }

    return total;
  }

  /**
   * Failed-login pressure over three trailing windows, for the header of the
   * admin "Sécurité" page. Only LOGIN_FAILED: the other event types are
   * deliberate account actions that read fine as a chronological list, whereas
   * failed logins only mean something as a rate. The ranking is what makes the
   * counts actionable — a hundred failures spread over every account is noise,
   * a hundred against one identifier is an attack.
   */
  async summary(now = new Date()): Promise<AdminSecuritySummaryResponseDto> {
    const type: SecurityEventType = "LOGIN_FAILED";
    const [total, last24h, last7d, last30d, byIdentifier] = await Promise.all([
      this.prisma.securityEvent.count({ where: { type } }),
      this.countFailedSince(sinceDaysAgo(now, 1)),
      this.countFailedSince(sinceDaysAgo(now, 7)),
      this.countFailedSince(sinceDaysAgo(now, 30)),
      this.prisma.securityEvent.groupBy({
        by: ["identifier"],
        where: {
          type,
          createdAt: { gte: sinceDaysAgo(now, TARGETS_WINDOW_DAYS) },
        },
        _count: { _all: true },
      }),
    ]);

    return {
      loginFailedTotal: total,
      loginFailed24h: last24h,
      loginFailed7d: last7d,
      loginFailed30d: last30d,
      topTargets7d: rankFailedTargets(
        byIdentifier
          // LOGIN_FAILED always writes identifier (see #record) — filter is
          // just to satisfy the now-nullable column's type.
          .filter(
            (row): row is typeof row & { identifier: string } =>
              row.identifier !== null,
          )
          .map((row) => ({
            identifier: row.identifier,
            failures: row._count._all,
          })),
      ),
    };
  }

  private countFailedSince(since: Date): Promise<number> {
    return this.prisma.securityEvent.count({
      where: { type: "LOGIN_FAILED", createdAt: { gte: since } },
    });
  }

  async list(
    params: ListSecurityEventsParams,
  ): Promise<PagedResult<SecurityEventResponseDto>> {
    const { skip, take, limit } =
      params.page ??
      parsePageQuery(undefined, undefined, SECURITY_EVENT_PAGE_SIZE);

    const rows = await this.prisma.securityEvent.findMany({
      where: {
        type: params.type,
        ...(params.identifier
          ? {
              OR: [
                {
                  identifier: {
                    contains: params.identifier,
                    mode: "insensitive",
                  },
                },
                {
                  user: {
                    email: { contains: params.identifier, mode: "insensitive" },
                  },
                },
              ],
            }
          : {}),
      },
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: "desc" },
      skip,
      take: take + 1,
    });
    const { items: events, hasMore } = toPagedResult(rows, limit);

    return {
      hasMore,
      items: events.map((e) => ({
        id: e.id,
        type: e.type as SecurityEventType,
        userId: e.userId,
        identifier: e.identifier ?? e.user?.email ?? null,
        detail: e.detail,
        userAgent: e.userAgent,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }
}
