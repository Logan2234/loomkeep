import { AlertGroup, ErrorCode } from "@loomkeep/shared/catalog";
import { HttpStatus, Injectable, Logger } from "@nestjs/common";
import { AppException } from "../common/app.exception";
import { CANONICAL_EXTERNAL_ID_SELECT } from "../common/external-id.util";
import { forEachIsolated } from "../jobs/for-each-isolated";
import { notificationCopy } from "../notifications/notification-copy";
import { avatarPath } from "../notifications/push-image";
import { PushService } from "../notifications/push.service";
import { PrismaService } from "../prisma/prisma.service";
import { itemHref } from "../work/item-href.util";
import { groupByUserAgentFamily } from "./admin-push.util";
import type { AdminPushBroadcastResultResponseDto } from "./dto/admin-push-broadcast-response.dto";
import type { AdminPushDeviceResponseDto } from "./dto/admin-push-device-response.dto";
import type { AdminPushSendResultResponseDto } from "./dto/admin-push-send-response.dto";
import type { AdminPushSummaryResponseDto } from "./dto/admin-push-summary-response.dto";
import type { SendAdminBroadcastPushDto } from "./dto/send-admin-broadcast-push.dto";
import type { SendAdminTestPushDto } from "./dto/send-admin-test-push.dto";
import { samplePush, type SampleContext } from "./push-samples";

/** Accounts a broadcast sends to at once. */
const BROADCAST_CONCURRENCY = 20;

@Injectable()
export class AdminPushService {
  private readonly logger = new Logger(AdminPushService.name);

  constructor(
    private readonly push: PushService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Instance-wide push reach, for the header of the Communications "Push" tab.
   * Active subscriptions only — a subscription the push service rejects is
   * deleted on the spot (see `PushService.sendToUserDetailed`), so there is no
   * dead-subscription count to report against it.
   */
  async summary(): Promise<AdminPushSummaryResponseDto> {
    const [byUserAgent, accounts] = await Promise.all([
      this.prisma.pushSubscription.groupBy({
        by: ["userAgent"],
        _count: { _all: true },
      }),
      this.prisma.user.count({ where: { pushSubscriptions: { some: {} } } }),
    ]);

    return {
      subscriptions: byUserAgent.reduce((sum, row) => sum + row._count._all, 0),
      accounts,
      byUserAgent: groupByUserAgentFamily(
        byUserAgent.map((row) => ({
          userAgent: row.userAgent,
          count: row._count._all,
        })),
      ),
    };
  }

  /** Devices the account matching `email` has an active push subscription on. */
  async devices(email: string): Promise<AdminPushDeviceResponseDto[]> {
    const user = await this.findUserByEmail(email);
    const devices = await this.push.listSubscriptions(user.id);
    return devices.map((d) => ({
      id: d.id,
      userAgent: d.userAgent,
      createdAt: d.createdAt.toISOString(),
    }));
  }

  /**
   * Sends a push to every device of the account matching `email`: one of
   * an alert's, as the account would get it (`type`), or a custom one.
   */
  async sendTest(
    dto: SendAdminTestPushDto,
  ): Promise<AdminPushSendResultResponseDto> {
    const user = await this.findUserByEmail(dto.email);
    const devices = await this.push.listSubscriptions(user.id);
    const copy = notificationCopy(user.locale);

    const results = await this.push.sendToUserDetailed(
      user.id,
      (dto.type &&
        samplePush(dto.type, copy, await this.sampleContext(user), {
          failing: dto.failingActions,
        })) || {
        title: dto.title?.trim() || "Loomkeep (admin)",
        body: dto.body?.trim() || copy.adminTestPush,
        url: "/app",
        group: AlertGroup.ANNOUNCEMENTS,
      },
    );

    return { subscriptionCount: devices.length, results };
  }

  /** Sends one push to every device subscribed on the instance, across every account. */
  async broadcast(
    dto: SendAdminBroadcastPushDto,
  ): Promise<AdminPushBroadcastResultResponseDto> {
    const subscribed = await this.prisma.pushSubscription.findMany({
      distinct: ["userId"],
      select: { userId: true, user: { select: { locale: true } } },
    });

    // Bounded: each send reads the account's devices and badge counts and
    // calls every push service, so thousands at once saturated the database
    // pool for the whole instance.
    const results: { ok: boolean }[] = [];
    const { failed } = await forEachIsolated(
      subscribed,
      async ({ userId, user }) => {
        results.push(
          ...(await this.push.sendToUserDetailed(userId, {
            title: dto.title?.trim() || "Loomkeep (admin)",
            body:
              dto.body?.trim() ||
              notificationCopy(user.locale).adminBroadcastPush,
            url: "/app",
            group: AlertGroup.ANNOUNCEMENTS,
          })),
        );
      },
      {
        logger: this.logger,
        label: ({ userId }) => `Broadcast push to ${userId}`,
        concurrency: BROADCAST_CONCURRENCY,
      },
    );

    // An account whose send threw counts once: its devices are unknown.
    return {
      accountCount: subscribed.length,
      deviceCount: results.length + failed,
      successCount: results.filter((r) => r.ok).length,
      failureCount: results.filter((r) => !r.ok).length + failed,
    };
  }

  /** The recipient's own picture stands in for the sender's; any work with a poster will do. */
  private async sampleContext(user: {
    id: string;
    avatarUpdatedAt: Date | null;
  }): Promise<SampleContext | undefined> {
    const item = await this.prisma.mediaItem.findFirst({
      where: { coverUrl: { not: null } },
      orderBy: { lastSyncedAt: "desc" },
      select: {
        title: true,
        type: true,
        coverUrl: true,
        ...CANONICAL_EXTERNAL_ID_SELECT,
      },
    });
    const avatar =
      user.avatarUpdatedAt && avatarPath(user.id, user.avatarUpdatedAt);

    return {
      avatar,
      work: item
        ? {
            title: item.title,
            url: itemHref("MEDIA", item),
            poster: item.coverUrl,
          }
        : {
            title: "Severance",
            url: "/app/media/series/95396",
            poster: null,
          },
    };
  }

  private async findUserByEmail(
    email: string,
  ): Promise<{ id: string; locale: string; avatarUpdatedAt: Date | null }> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, locale: true, avatarUpdatedAt: true },
    });
    if (!user)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.AdminAccountNotFound,
      );
    return user;
  }
}
