import type { Locale } from "@loomkeep/shared/catalog";
import type { TrendPeriod } from "@loomkeep/shared/contracts";
import { DORMANT_AFTER_DAYS } from "@loomkeep/shared/contracts";
import type { AcquisitionSource, ProfileAccess } from "@loomkeep/shared/enums";
import { DigestCadence } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { DAY_MS } from "../common/date.util";
import { PrismaService } from "../prisma/prisma.service";
import {
  ageDistributionBuckets,
  cohortMonthStarts,
  cohortRetention,
  enabledDomainCountBuckets,
  type CohortUser,
} from "./admin-accounts-stats.util";
import { bucketize, trendBucketStarts } from "./admin-stats.util";
import type { AdminAccountsSectionResponseDto } from "./dto/admin-accounts-section-response.dto";
import type { AdminNewAccountsTrendResponseDto } from "./dto/admin-new-accounts-trend-response.dto";

/** Default bucket size of the "Nouveaux comptes" card before the user picks one. */
const DEFAULT_PERIOD: TrendPeriod = "week";

const DORMANT_AFTER_MS = DORMANT_AFTER_DAYS * DAY_MS;

const RECENT_OTHER_ACQUISITION_LIMIT = 10;

/**
 * "Comptes & engagement" section of /admin/stats.
 *
 * Activity is read from `RefreshToken.lastUsedAt` rather than `ActivityEvent`:
 * events only exist since P4, so any account older than that would look dead.
 * A session's `lastUsedAt` is bumped on every refresh rotation, which makes it
 * the one signal that spans the whole history of the instance.
 */
@Injectable()
export class AdminAccountsStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(): Promise<AdminAccountsSectionResponseDto> {
    const now = new Date();
    const [
      total,
      newAccounts,
      cohorts,
      byEnabledDomainCount,
      byProfileAccess,
      health,
      age,
      byLocale,
      departures,
      acquisition,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.getNewAccountsTrend(DEFAULT_PERIOD, now),
      this.cohorts(now),
      this.enabledDomains(),
      this.profileAccess(),
      this.health(now),
      this.ageStats(now),
      this.localeStats(),
      this.departures(now),
      this.acquisition(),
    ]);

    return {
      generatedAt: now.toISOString(),
      total,
      newAccounts,
      cohorts,
      byEnabledDomainCount,
      byProfileAccess,
      health,
      age,
      byLocale,
      departureReasons: departures.reasons,
      departures: departures.total,
      acquisition,
    };
  }

  /** Registration curve at one bucket size — the card's period picker re-queries this alone. */
  async getNewAccountsTrend(
    period: TrendPeriod,
    now = new Date(),
  ): Promise<AdminNewAccountsTrendResponseDto> {
    const starts = trendBucketStarts(period, now);
    const [created, totalAccounts] = await Promise.all([
      this.prisma.user.findMany({
        where: { createdAt: { gte: starts[0] } },
        select: { createdAt: true },
      }),
      this.prisma.user.count(),
    ]);

    const points = bucketize(
      created.map((u) => u.createdAt),
      starts,
    );

    return {
      period,
      points,
      totalAccounts,
      delta: points[points.length - 1]?.count ?? 0,
    };
  }

  /** Rolling window of signup-month cohorts, oldest first (the table's staircase). */
  private async cohorts(
    now: Date,
  ): Promise<AdminAccountsSectionResponseDto["cohorts"]> {
    const months = cohortMonthStarts(now);
    const users = await this.prisma.user.findMany({
      where: { createdAt: { gte: months[0] } },
      select: { createdAt: true, lastActiveAt: true },
    });

    const cohortUsers: CohortUser[] = users.map((u) => ({
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt,
    }));

    return cohortRetention(cohortUsers, months);
  }

  private async enabledDomains(): Promise<
    AdminAccountsSectionResponseDto["byEnabledDomainCount"]
  > {
    const users = await this.prisma.user.findMany({
      select: { enabledDomains: true },
    });
    return enabledDomainCountBuckets(users);
  }

  private async profileAccess(): Promise<
    AdminAccountsSectionResponseDto["byProfileAccess"]
  > {
    const rows = await this.prisma.user.groupBy({
      by: ["profileAccess"],
      _count: { _all: true },
    });
    return rows
      .map((r) => ({
        access: r.profileAccess as ProfileAccess,
        count: r._count._all,
      }))
      .sort((a, b) => b.count - a.count);
  }

  private async health(
    now: Date,
  ): Promise<AdminAccountsSectionResponseDto["health"]> {
    const activeSince = (ms: number) =>
      this.prisma.user.count({
        where: {
          refreshTokens: {
            some: { lastUsedAt: { gte: new Date(now.getTime() - ms) } },
          },
        },
      });

    const dormantCutoff = new Date(now.getTime() - DORMANT_AFTER_MS);
    const [
      active24h,
      active30d,
      dormant,
      activeSessions,
      emailVerified,
      withPush,
      withNewsletter,
      withEpisodeEmail,
    ] = await Promise.all([
      activeSince(DAY_MS),
      activeSince(30 * DAY_MS),
      // `none` also catches accounts that never opened a session at all.
      this.prisma.user.count({
        where: {
          refreshTokens: { none: { lastUsedAt: { gte: dormantCutoff } } },
        },
      }),
      this.prisma.refreshToken.count({ where: { expiresAt: { gt: now } } }),
      this.prisma.user.count({ where: { emailVerified: true } }),
      this.prisma.user.count({ where: { pushSubscriptions: { some: {} } } }),
      this.prisma.user.count({
        where: { preferences: { notifyNewsletter: true } },
      }),
      this.prisma.user.count({
        where: {
          preferences: { notifyEmail: { not: DigestCadence.DISABLED } },
        },
      }),
    ]);

    return {
      active24h,
      active30d,
      dormant,
      activeSessions,
      emailVerified,
      withPush,
      withNewsletter,
      withEpisodeEmail,
    };
  }

  private async ageStats(
    now: Date,
  ): Promise<AdminAccountsSectionResponseDto["age"]> {
    const users = await this.prisma.user.findMany({
      select: {
        birthDate: true,
        preferences: { select: { allowAdultContent: true } },
      },
    });
    const total = users.length;
    const withBirthDate = users
      .map((u) => u.birthDate)
      .filter((d): d is Date => d !== null);
    const percent = (count: number) =>
      total === 0 ? 0 : Math.round((count / total) * 100);

    return {
      distribution: ageDistributionBuckets(withBirthDate, now),
      birthDateSetPercent: percent(withBirthDate.length),
      adultContentPercent: percent(
        users.filter((u) => u.preferences?.allowAdultContent).length,
      ),
    };
  }

  /** Self-deletions of the last 12 months, and the reasons some gave. */
  private async departures(now: Date): Promise<{
    total: number;
    reasons: AdminAccountsSectionResponseDto["departureReasons"];
  }> {
    const since = new Date(now);
    since.setUTCFullYear(since.getUTCFullYear() - 1);
    const rows = await this.prisma.accountDeletionFeedback.groupBy({
      by: ["reason"],
      where: { deletedAt: { gte: since } },
      _count: { _all: true },
    });
    return {
      total: rows.reduce((sum, r) => sum + r._count._all, 0),
      reasons: rows
        .flatMap((r) =>
          r.reason === null ? [] : [{ reason: r.reason, count: r._count._all }],
        )
        .sort((a, b) => b.count - a.count),
    };
  }

  /**
   * No answer timestamp is stored: the question comes at the end of
   * onboarding, so the account's creation date stands in for it.
   */
  private async acquisition(): Promise<
    AdminAccountsSectionResponseDto["acquisition"]
  > {
    const [rows, recentOther] = await Promise.all([
      this.prisma.userOnboarding.groupBy({
        by: ["acquisitionSource"],
        where: { acquisitionSource: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.userOnboarding.findMany({
        where: { acquisitionSourceOther: { not: null } },
        orderBy: { user: { createdAt: "desc" } },
        take: RECENT_OTHER_ACQUISITION_LIMIT,
        select: { acquisitionSourceOther: true },
      }),
    ]);
    return {
      bySource: rows
        .flatMap((r) =>
          r.acquisitionSource === null
            ? []
            : [
                {
                  source: r.acquisitionSource as AcquisitionSource,
                  count: r._count._all,
                },
              ],
        )
        .sort((a, b) => b.count - a.count),
      recentOther: recentOther.flatMap((u) =>
        u.acquisitionSourceOther === null ? [] : [u.acquisitionSourceOther],
      ),
    };
  }

  private async localeStats(): Promise<
    AdminAccountsSectionResponseDto["byLocale"]
  > {
    const rows = await this.prisma.user.groupBy({
      by: ["locale"],
      _count: { _all: true },
    });
    return rows
      .map((r) => ({ locale: r.locale as Locale, count: r._count._all }))
      .sort((a, b) => b.count - a.count);
  }
}
