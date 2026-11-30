import { Domain, XpReason } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { ReadingGoalReachedEvent } from "../books/book.events";
import { sinceDaysAgo } from "../common/date.util";
import { SagaCompletedEvent } from "../work/entry.events";
import { AchievementService } from "./achievements/achievement.service";
import { ACHIEVEMENT_KEYS_BY_XP_REASON } from "./achievements/triggers";
import {
  MIN_REWARDED_READING_GOAL,
  readingGoalXp,
  sagaCompletionXp,
} from "./xp-rules";
import { XpService } from "./xp.service";

// How long a reading goal must stand unchanged before meeting it pays XP:
// set the day it's reached, it would be a formality.
const GOAL_SETTLED_DAYS = 30;

/** Where a completed saga's XP line leads: its domain's sagas view. */
const SAGAS_HREF: Partial<Record<Domain, string>> = {
  [Domain.MEDIA]: "/app/media?vue=sagas",
  [Domain.GAMES]: "/app/games?vue=sagas",
  [Domain.BOOKS]: "/app/books?vue=sagas",
};

/** The XP of what finishing a work completes beyond it: a saga, a reading goal. */
@Injectable()
export class MilestoneXpListener {
  constructor(
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
  ) {}

  /** SAGA_COMPLETED, once per saga, sized by its number of works. */
  @OnEvent(SagaCompletedEvent.NAME)
  async onSagaCompleted(event: SagaCompletedEvent): Promise<void> {
    await this.xp.award(
      event.userId,
      XpReason.SAGA_COMPLETED,
      event.saga.key,
      sagaCompletionXp(event.works),
      {
        title: event.saga.title,
        href: SAGAS_HREF[event.domain] ?? null,
        data: {},
      },
    );
    await this.achievements.evaluate(
      event.userId,
      ACHIEVEMENT_KEYS_BY_XP_REASON[XpReason.SAGA_COMPLETED],
    );
  }

  /**
   * READING_GOAL_REACHED, once per goal and sized by it, so lowering a goal
   * to what's already read pays little; and only for a goal that stood a
   * month unchanged.
   */
  @OnEvent(ReadingGoalReachedEvent.NAME)
  async onReadingGoalReached(event: ReadingGoalReachedEvent): Promise<void> {
    const { goal } = event;

    if (
      goal.target < MIN_REWARDED_READING_GOAL ||
      goal.updatedAt > sinceDaysAgo(new Date(), GOAL_SETTLED_DAYS)
    ) {
      return;
    }

    await this.xp.award(
      event.userId,
      XpReason.READING_GOAL_REACHED,
      goal.id,
      readingGoalXp(goal.target),
      {
        title: null,
        href: "/app/books",
        data: { goalTarget: goal.target, goalYear: goal.year },
      },
    );
  }
}
