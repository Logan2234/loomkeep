import { Injectable } from "@nestjs/common";
import { sinceDaysAgo } from "../common/date.util";
import { PrismaService } from "../prisma/prisma.service";
import { AdminService } from "./admin.service";
import type { PublicStatsSummaryDto } from "./public-stats.types";
import { UpdateCheckService } from "./update-check.service";

@Injectable()
export class PublicStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly admin: AdminService,
    private readonly updateCheck: UpdateCheckService,
  ) {}

  async summary(): Promise<PublicStatsSummaryDto> {
    const sevenDaysAgo = sinceDaysAgo(new Date(), 7);

    // getServicesStatus() is the odd one out among these four: it live-probes
    // every external provider (TMDB, IGDB...) with no caching, so
    // this endpoint costs one probe round on every ~10s Homepage poll.
    const [userCount, openReports, newUsers7d, { services }, update] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.report.count({ where: { status: "PENDING" } }),
        this.prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
        this.admin.getServicesStatus(),
        this.updateCheck.status(),
      ]);
    const knowsLatest = update.enabled && update.latestVersion !== null;

    // Same "healthy/live" definition as apps/web's /admin/services page:
    // planned (comingSoon) providers excluded, healthy = configured and
    // either probed-OK or unprobeable (reachable stays null for those).
    const live = services.filter((s) => !s.comingSoon);
    const healthy = live.filter((s) => s.configured && s.reachable !== false);

    return {
      // Reaching this line means every query above already resolved — no
      // separate check needed. All string/number, unlike @nestjs/terminus's
      // /health shape (an `error` object, `{}` when healthy): Homepage's
      // customapi widget rendered that object and crashed outright (React
      // error #31, "Objects are not valid as a React child") even after
      // mapping+remapping it — found live, twice.
      status: "ok",
      userCount,
      openReports,
      newUsers7d,
      operational: `${healthy.length}/${live.length}`,
      // Set at build time (see apps/api/Dockerfile) — "unknown" outside a
      // CI-built image (pnpm dev, or any docker compose run against a
      // locally-tagged image rather than one pulled from GHCR).
      gitSha: (process.env.GIT_SHA ?? "unknown").slice(0, 7),
      version: update.currentVersion,
      latestVersion: knowsLatest ? update.latestVersion! : "unknown",
      updateAvailable: !knowsLatest
        ? "unknown"
        : update.updateAvailable
          ? "yes"
          : "no",
    };
  }
}
