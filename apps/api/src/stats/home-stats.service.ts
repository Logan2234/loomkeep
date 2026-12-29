import { Domain, TrackingCycleStatus } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { podcastListenTotals } from "../podcasts/podcast-listens.queries";
import { PrismaService } from "../prisma/prisma.service";
import { DomainGateService } from "../users/domain-gate.service";
import type {
  FiguresResponseDto,
  MyYearResponseDto,
} from "./dto/my-year-response.dto";
import type { ProfileFiguresResponseDto } from "./dto/profile-figures-response.dto";

/**
 * What a member saw, played, read and heard, over a year or in all: the home
 * page's « Mon année » and the profile's « En chiffres ». Counting stats, so
 * free — nothing here is premium.
 */
@Injectable()
export class HomeStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly domainGate: DomainGateService,
  ) {}

  /**
   * What the user saw, played, read and heard in `year` (UTC calendar year),
   * one block per enabled domain. Game minutes and book pages come from
   * logged sessions only: Steam's playtime has no date to place it in a year.
   */
  async myYear(userId: string, year: number): Promise<MyYearResponseDto> {
    return {
      year,
      ...(await this.summarize(userId, {
        gte: new Date(Date.UTC(year, 0, 1)),
        lt: new Date(Date.UTC(year + 1, 0, 1)),
      })),
    };
  }

  /**
   * The profile's « En chiffres » (PRV-05): `year` as « Mon année » counts
   * it, and the same figures over the whole library.
   */
  async profileFigures(
    userId: string,
    year: number,
  ): Promise<ProfileFiguresResponseDto> {
    const [thisYear, allTime] = await Promise.all([
      this.myYear(userId, year),
      this.summarize(userId, null),
    ]);
    return { thisYear, allTime };
  }

  /**
   * One block per enabled domain, over `within` or, when null, everything:
   * then a film or an album counts once finished, whatever its date.
   */
  private async summarize(
    userId: string,
    within: { gte: Date; lt: Date } | null,
  ): Promise<FiguresResponseDto> {
    const enabled = await this.domainGate.getEnabledDomains(userId);
    const finished = within ?? { not: null };
    const dated = within ?? undefined;
    const summary: FiguresResponseDto = {};
    const tasks: Promise<void>[] = [];

    if (enabled.includes(Domain.MEDIA)) {
      tasks.push(
        (async () => {
          const [movies, replays, episodes] = await Promise.all([
            this.prisma.mediaEntry.findMany({
              where: {
                userId,
                finishedAt: finished,
                mediaItem: { type: "MOVIE" },
              },
              select: { mediaItem: { select: { runtimeMin: true } } },
            }),
            this.prisma.movieReplay.findMany({
              where: { mediaEntry: { userId }, finishedAt: dated },
              select: {
                mediaEntry: {
                  select: { mediaItem: { select: { runtimeMin: true } } },
                },
              },
            }),
            within
              ? this.prisma.$queryRaw<
                  { count: bigint; minutes: bigint | null }[]
                >`
                  SELECT COUNT(*) AS count, SUM(e."runtimeMin") AS minutes
                  FROM "EpisodeWatch" w JOIN "Episode" e ON e.id = w."episodeId"
                  WHERE w."userId" = ${userId}
                    AND w."watchedAt" >= ${within.gte} AND w."watchedAt" < ${within.lt}`
              : this.prisma.$queryRaw<
                  { count: bigint; minutes: bigint | null }[]
                >`
                  SELECT COUNT(*) AS count, SUM(e."runtimeMin") AS minutes
                  FROM "EpisodeWatch" w JOIN "Episode" e ON e.id = w."episodeId"
                  WHERE w."userId" = ${userId}`,
          ]);
          const movieMinutes =
            movies.reduce((sum, m) => sum + (m.mediaItem.runtimeMin ?? 0), 0) +
            replays.reduce(
              (sum, r) => sum + (r.mediaEntry.mediaItem.runtimeMin ?? 0),
              0,
            );
          summary.video = {
            movies: movies.length + replays.length,
            episodes: Number(episodes[0]?.count ?? 0),
            minutes: movieMinutes + Number(episodes[0]?.minutes ?? 0),
          };
        })(),
      );
    }

    if (enabled.includes(Domain.GAMES)) {
      tasks.push(
        (async () => {
          const [finished, sessions] = await Promise.all([
            this.prisma.gamePlaythrough.count({
              where: {
                gameEntry: { userId },
                status: TrackingCycleStatus.COMPLETED,
                finishedAt: dated,
              },
            }),
            this.prisma.gameSession.aggregate({
              where: { gameEntry: { userId }, occurredAt: dated },
              _sum: { durationMinutes: true },
            }),
          ]);
          summary.games = {
            finished,
            minutes: sessions._sum.durationMinutes ?? 0,
          };
        })(),
      );
    }

    if (enabled.includes(Domain.BOOKS)) {
      tasks.push(
        (async () => {
          const [read, sessions] = await Promise.all([
            this.prisma.bookReading.count({
              where: {
                bookEntry: { userId },
                status: TrackingCycleStatus.COMPLETED,
                finishedAt: dated,
              },
            }),
            this.prisma.bookSession.aggregate({
              where: { bookEntry: { userId }, occurredAt: dated },
              _sum: { pagesRead: true },
            }),
          ]);
          summary.books = { read, pages: sessions._sum.pagesRead ?? 0 };
        })(),
      );
    }

    if (enabled.includes(Domain.MUSIC)) {
      tasks.push(
        (async () => {
          summary.music = {
            listened: await this.prisma.musicEntry.count({
              where: { userId, status: "LISTENED", finishedAt: dated },
            }),
          };
        })(),
      );
    }

    if (enabled.includes(Domain.PODCASTS)) {
      tasks.push(
        (async () => {
          const { listens, seconds } = await podcastListenTotals(
            this.prisma,
            userId,
            within,
          );
          summary.podcasts = {
            episodes: listens,
            minutes: Math.round(seconds / 60),
          };
        })(),
      );
    }

    await Promise.all(tasks);
    return summary;
  }
}
