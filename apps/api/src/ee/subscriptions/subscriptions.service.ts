import { ErrorCode } from "@loomkeep/shared/catalog";
import { MediaType } from "@loomkeep/shared/enums";
import { episodeRuntimeFor, runtimeFor } from "@loomkeep/shared/rules";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../../common/app.exception";
import { EntitlementService } from "../../entitlements/entitlement.service";
import { MediaLibraryService } from "../../media/media-library.service";
import { MediaProgressService } from "../../media/media-progress.service";
import { type MyServices, offeredBy } from "../../media/streaming-offers.util";
import { PrismaService } from "../../prisma/prisma.service";
import { saveSubscriptionPrice } from "../../users/user-subscription-price.writer";
import type { SetSubscriptionPriceBody } from "./dto/subscription-price.dto";
import type { SubscriptionsBilanResponseDto } from "./dto/subscriptions-bilan-response.dto";
import { summarizeSubscriptions } from "./subscriptions-bilan.util";

const RECENT_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The premium bilan of Réglages › Mes services: what each of the user's
 * streaming services brings to their pile, what they watched on it lately,
 * and what it costs them.
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
    private readonly library: MediaLibraryService,
    private readonly progress: MediaProgressService,
  ) {}

  async bilan(
    userId: string,
    acceptLanguage?: string,
  ): Promise<SubscriptionsBilanResponseDto> {
    await this.requirePremium(userId);
    const services = await this.progress.myServices(userId, acceptLanguage);
    const since = new Date(Date.now() - RECENT_DAYS * DAY_MS);
    const [pile, recentMinutes, lastWatchedAt, priceRows] = await Promise.all([
      this.library.pileTitles(userId),
      this.recentMinutes(userId, since),
      this.lastWatchedAt(userId, services),
      this.prisma.userSubscriptionPrice.findMany({ where: { userId } }),
    ]);
    const pileIds = pile.map((title) => title.mediaItemId);
    const [offers, pendingTitles] = await Promise.all([
      this.prisma.mediaStreamingOffer.findMany({
        where: {
          region: services.region,
          mediaItemId: { in: [...pileIds, ...recentMinutes.keys()] },
        },
        select: { mediaItemId: true, providerId: true },
      }),
      this.prisma.mediaItem.count({
        where: { id: { in: pileIds }, offersSyncedAt: null },
      }),
    ]);

    return {
      region: services.region,
      ...summarizeSubscriptions({
        providerIds: services.providerIds,
        pile,
        offers,
        recentMinutes,
        lastWatchedAt,
        prices: new Map(
          priceRows.map((row) => [
            row.providerId,
            { amountMinor: row.amountMinor, currency: row.currency },
          ]),
        ),
      }),
      pendingTitles,
    };
  }

  async setPrice(
    userId: string,
    providerId: number,
    body: SetSubscriptionPriceBody | null,
  ): Promise<void> {
    await this.requirePremium(userId);
    await saveSubscriptionPrice(
      this.prisma,
      userId,
      providerId,
      body && { amountMinor: body.amountMinor, currency: body.currency },
    );
  }

  /** Minutes watched per title since `since`: episodes, films and their replays. */
  private async recentMinutes(
    userId: string,
    since: Date,
  ): Promise<Map<string, number>> {
    const [episodes, films, replays] = await Promise.all([
      this.prisma.episodeWatch.findMany({
        where: { userId, watchedAt: { gte: since } },
        select: {
          episode: {
            select: {
              runtimeMin: true,
              season: {
                select: {
                  mediaItemId: true,
                  mediaItem: { select: { type: true, runtimeMin: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.mediaEntry.findMany({
        where: {
          userId,
          finishedAt: { gte: since },
          mediaItem: { type: MediaType.MOVIE },
        },
        select: {
          mediaItemId: true,
          mediaItem: { select: { runtimeMin: true } },
        },
      }),
      this.prisma.movieReplay.findMany({
        where: { finishedAt: { gte: since }, mediaEntry: { userId } },
        select: {
          mediaEntry: {
            select: {
              mediaItemId: true,
              mediaItem: { select: { runtimeMin: true } },
            },
          },
        },
      }),
    ]);

    const minutes = new Map<string, number>();
    const add = (mediaItemId: string, amount: number) =>
      minutes.set(mediaItemId, (minutes.get(mediaItemId) ?? 0) + amount);

    for (const { episode } of episodes) {
      const { mediaItemId, mediaItem } = episode.season;
      add(
        mediaItemId,
        episodeRuntimeFor(
          mediaItem.type as MediaType,
          episode.runtimeMin,
          mediaItem.runtimeMin,
        ),
      );
    }

    for (const film of [...films, ...replays.map((r) => r.mediaEntry)]) {
      add(
        film.mediaItemId,
        runtimeFor(MediaType.MOVIE, film.mediaItem.runtimeMin),
      );
    }

    return minutes;
  }

  /** Per service, the last viewing of a title it includes today. */
  private async lastWatchedAt(
    userId: string,
    services: MyServices,
  ): Promise<Map<number, Date | null>> {
    const entries = await Promise.all(
      services.providerIds.map(async (providerId) => {
        const offered = offeredBy(services, [providerId]);
        const [episode, film, replay] = await Promise.all([
          this.prisma.episodeWatch.aggregate({
            where: { userId, episode: { season: { mediaItem: offered } } },
            _max: { watchedAt: true },
          }),
          this.prisma.mediaEntry.aggregate({
            where: { userId, mediaItem: offered },
            _max: { finishedAt: true },
          }),
          this.prisma.movieReplay.aggregate({
            where: { mediaEntry: { userId, mediaItem: offered } },
            _max: { finishedAt: true },
          }),
        ]);
        const dates = [
          episode._max.watchedAt,
          film._max.finishedAt,
          replay._max.finishedAt,
        ].filter((d): d is Date => d !== null);
        const latest = dates.length
          ? new Date(Math.max(...dates.map((d) => d.getTime())))
          : null;
        return [providerId, latest] as const;
      }),
    );
    return new Map(entries);
  }

  private async requirePremium(userId: string): Promise<void> {
    if (!(await this.entitlements.isEffectivelyPremium(userId))) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.UserPremiumRequired,
        undefined,
        "This feature is reserved for premium accounts",
      );
    }
  }
}
