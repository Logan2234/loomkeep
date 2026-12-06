import { SecurityEventType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { sinceDaysAgo, startOfUtcDay } from "../common/date.util";
import { PrismaService } from "../prisma/prisma.service";
import { providerCallRows } from "./admin-system-stats.util";
import { AdminService } from "./admin.service";
import type { AdminSystemSectionResponseDto } from "./dto/admin-system-section-response.dto";
import { InstancePingService } from "./instance-ping.service";
import { SelfHostSurveyService } from "./self-host-survey.service";

/**
 * "Système" section of /admin/stats: what the instance costs to run. Every
 * figure here is a live snapshot — none of it is historised (see the
 * admin-panel-idea memory for why).
 */
@Injectable()
export class AdminSystemStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly admin: AdminService,
    private readonly instancePings: InstancePingService,
    private readonly surveys: SelfHostSurveyService,
  ) {}

  async getStats(): Promise<AdminSystemSectionResponseDto> {
    const now = new Date();
    const [providerCalls, ops, selfHostedInstances, selfHostSurvey] =
      await Promise.all([
        this.providerCalls(now),
        this.ops(now),
        this.instancePings.summary(),
        this.surveys.summary(),
      ]);

    return {
      generatedAt: now.toISOString(),
      providerCalls,
      ops,
      selfHostedInstances,
      selfHostSurvey,
    };
  }

  private async providerCalls(
    now: Date,
  ): Promise<AdminSystemSectionResponseDto["providerCalls"]> {
    const rows = await this.prisma.apiCallCounter.findMany({
      where: { day: startOfUtcDay(now) },
      select: { provider: true, count: true },
    });

    return providerCallRows(
      new Map(rows.map((r) => [r.provider, r.count])),
      this.admin.getProviderQuotaSpecs(),
    );
  }

  private async ops(now: Date): Promise<AdminSystemSectionResponseDto["ops"]> {
    const [notificationsTotal, pushSubscriptions, failedLogins24h, lastBackup] =
      await Promise.all([
        this.prisma.notification.count(),
        this.prisma.pushSubscription.count(),
        this.prisma.securityEvent.count({
          where: {
            type: SecurityEventType.LOGIN_FAILED,
            createdAt: { gte: sinceDaysAgo(now, 1) },
          },
        }),
        this.prisma.backupFile.findFirst({
          orderBy: { createdAt: "desc" },
          select: { createdAt: true, sizeBytes: true },
        }),
      ]);

    return {
      notificationsTotal,
      pushSubscriptions,
      failedLogins24h,
      lastBackup: lastBackup
        ? {
            createdAt: lastBackup.createdAt.toISOString(),
            sizeBytes: Number(lastBackup.sizeBytes),
          }
        : null,
    };
  }
}
