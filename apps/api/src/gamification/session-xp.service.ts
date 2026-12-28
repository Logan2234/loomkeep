import { XpReason } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { addDays, sinceDaysAgo } from "../common/date.util";
import { localDay, localDayOrUtc } from "../common/local-day.util";
import { PrismaService } from "../prisma/prisma.service";
import { timezoneOf } from "../users/user.queries";
import { XpService } from "./xp.service";

@Injectable()
export class SessionXpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly xp: XpService,
  ) {}

  async awardForToday(userId: string, now = new Date()): Promise<boolean> {
    const day = await this.dayFor(userId, now);
    return this.xp.award(
      userId,
      XpReason.SESSION_DAY_LOGGED,
      this.sourceId(userId, day),
    );
  }

  async refreshAfterDelete(userId: string, createdAt: Date): Promise<void> {
    const timezone = await timezoneOf(this.prisma, userId);
    const day = localDayOrUtc(timezone, createdAt);
    const from = sinceDaysAgo(createdAt, 2);
    const to = addDays(createdAt, 2);

    const [games, books] = await Promise.all([
      this.prisma.gameSession.findMany({
        where: {
          gameEntry: { userId },
          createdAt: { gte: from, lte: to },
          source: { not: "IMPORT" },
        },
        select: { createdAt: true },
      }),
      this.prisma.bookSession.findMany({
        where: {
          bookEntry: { userId },
          createdAt: { gte: from, lte: to },
          source: { not: "IMPORT" },
        },
        select: { createdAt: true },
      }),
    ]);

    const remains = [...games, ...books].some(
      (session) => localDay(timezone, session.createdAt) === day,
    );

    if (!remains) {
      await this.xp.revokeBySource(userId, "SESSION_DAY", [
        this.sourceId(userId, day),
      ]);
    }
  }

  private async dayFor(userId: string, date: Date): Promise<string> {
    const timezone = await timezoneOf(this.prisma, userId);
    return localDayOrUtc(timezone, date);
  }

  private sourceId(userId: string, day: string): string {
    return `${userId}:${day}`;
  }
}
