import { Domain, TrackingCycleStatus } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { localYear, localYearRange } from "../common/local-day.util";
import { PrismaService } from "../prisma/prisma.service";
import { SagaCompletedEvent } from "../work/entry.events";
import { BookSagaService } from "./book-saga.service";
import { ReadingGoalReachedEvent } from "./book.events";

/**
 * What finishing a book can complete beyond the book itself: its series and
 * the year's reading goal. Shared by the two ways a reading ends: marking
 * the book read, and the session that reaches its last page.
 */
@Injectable()
export class BookMilestonesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventEmitter2,
    private readonly sagas: BookSagaService,
  ) {}

  /**
   * Publishes the series the book completes, and the reading goal reached for
   * the year it was finished in.
   */
  async publishFinish(
    userId: string,
    bookItemId: string,
    finishedAt: Date | null,
  ): Promise<void> {
    // The year the reader is in when they finish, as for their session days:
    // a book closed on New Year's Eve evening in Paris counts for the new one.
    await this.publishReadingGoal(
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

    await this.eventBus.emitAsync(
      SagaCompletedEvent.NAME,
      new SagaCompletedEvent(
        userId,
        Domain.BOOKS,
        { key: item.seriesKey, title: saga.title },
        saga.works,
      ),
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

  /** The year's goal, once the books finished in it reach its target. */
  private async publishReadingGoal(
    userId: string,
    year: number,
  ): Promise<void> {
    const goal = await this.prisma.readingGoal.findUnique({
      where: { userId_year: { userId, year } },
    });
    if (!goal) return;

    const completed = await this.countFinishedInYear(userId, year);
    if (completed < goal.target) return;

    await this.eventBus.emitAsync(
      ReadingGoalReachedEvent.NAME,
      new ReadingGoalReachedEvent(userId, {
        id: goal.id,
        year,
        target: goal.target,
        updatedAt: goal.updatedAt,
      }),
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
