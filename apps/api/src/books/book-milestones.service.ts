import { TrackingCycleStatus, XpReason } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { sinceDaysAgo } from "../common/date.util";
import { localYear, localYearRange } from "../common/local-day.util";
import { AchievementService } from "../gamification/achievements/achievement.service";
import { ACHIEVEMENT_KEYS_BY_XP_REASON } from "../gamification/achievements/triggers";
import {
  MIN_REWARDED_READING_GOAL,
  readingGoalXp,
  sagaCompletionXp,
} from "../gamification/xp-rules";
import { XpService } from "../gamification/xp.service";
import { PrismaService } from "../prisma/prisma.service";
import { BookSagaService } from "./book-saga.service";

// How long a reading goal must stand unchanged before meeting it pays XP.
const GOAL_SETTLED_DAYS = 30;

/**
 * What finishing a book can complete beyond the book itself: its series and
 * the year's reading goal. Shared by the two ways a reading ends: marking
 * the book read, and the session that reaches its last page.
 */
@Injectable()
export class BookMilestonesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
    private readonly sagas: BookSagaService,
  ) {}

  /**
   * SAGA_COMPLETED (once per series) when the book completes its series, and
   * READING_GOAL_REACHED (once per goal) for the year it was finished in.
   */
  async awardFinish(
    userId: string,
    bookItemId: string,
    finishedAt: Date | null,
  ): Promise<void> {
    // The year the reader is in when they finish, as for their session days:
    // a book closed on New Year's Eve evening in Paris counts for the new one.
    await this.awardReadingGoal(
      userId,
      localYear(await this.timezoneOf(userId), finishedAt ?? new Date()),
    );

    const item = await this.prisma.bookItem.findUnique({
      where: { id: bookItemId },
      select: { seriesKey: true },
    });
    if (!item?.seriesKey) return;
    const saga = await this.sagas.completed(userId, item.seriesKey);
    if (!saga) return;

    await this.xp.award(
      userId,
      XpReason.SAGA_COMPLETED,
      item.seriesKey,
      sagaCompletionXp(saga.works),
      { title: saga.title, href: "/app/books?vue=sagas", data: {} },
    );
    await this.achievements.evaluate(
      userId,
      ACHIEVEMENT_KEYS_BY_XP_REASON[XpReason.SAGA_COMPLETED],
    );
  }

  /**
   * Books finished in `year`, in the user's time zone: every completed
   * reading counts once, whatever the entry's status now.
   */
  async countFinishedInYear(userId: string, year: number): Promise<number> {
    const range = localYearRange(await this.timezoneOf(userId), year);

    return this.prisma.bookReading.count({
      where: {
        finishedAt: range,
        status: TrackingCycleStatus.COMPLETED,
        bookEntry: { userId },
      },
    });
  }

  /**
   * READING_GOAL_REACHED, sized by the goal — so lowering it to what's
   * already read pays little. A goal must also have stood a month unchanged
   * when it is met: set the day it's reached, it would be a formality.
   */
  private async awardReadingGoal(userId: string, year: number): Promise<void> {
    const goal = await this.prisma.readingGoal.findUnique({
      where: { userId_year: { userId, year } },
    });

    if (
      !goal ||
      goal.target < MIN_REWARDED_READING_GOAL ||
      goal.updatedAt > sinceDaysAgo(new Date(), GOAL_SETTLED_DAYS)
    ) {
      return;
    }

    const completed = await this.countFinishedInYear(userId, year);
    if (completed < goal.target) return;

    await this.xp.award(
      userId,
      XpReason.READING_GOAL_REACHED,
      goal.id,
      readingGoalXp(goal.target),
      {
        title: null,
        href: "/app/books",
        data: { goalTarget: goal.target, goalYear: year },
      },
    );
  }

  private async timezoneOf(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });
    return user?.timezone ?? "UTC";
  }
}
