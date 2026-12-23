import { type Domain, XpReason } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import {
  CycleCompletionChangedEvent,
  EntryAddedEvent,
  EntryCompletionChangedEvent,
  EntryRemovedEvent,
} from "../work/entry.events";
import { AchievementService } from "./achievements/achievement.service";
import {
  ACHIEVEMENT_KEYS_BY_XP_REASON,
  ACHIEVEMENT_KEYS_ON_ENTRY_ADDED,
} from "./achievements/triggers";
import { bookFinishedXp, gameFinishedXp, replayXp } from "./xp-rules";
import { XpService } from "./xp.service";

/**
 * The XP a domain's finished status earns. Domains join as they move to the
 * entry events (API-08); one missing here earns nothing on completion.
 */
const COMPLETION_XP: Partial<
  Record<Domain, { sourceType: string; reason: XpReason }>
> = {
  MUSIC: { sourceType: "MusicEntry", reason: XpReason.ALBUM_LISTENED },
  // A film; a series completes through its episodes, not its status.
  MEDIA: { sourceType: "MediaEntry", reason: XpReason.MOVIE_WATCHED },
};

/**
 * What finishing a cycle earns, per domain: the reason of a first finish and
 * of a replay, the source the XP is filed under, and the first finish's
 * amount from the work's length (a replay pays half of it).
 */
const CYCLE_XP: Partial<
  Record<
    Domain,
    {
      sourceType: string;
      first: XpReason;
      replay: XpReason;
      firstXp: (length: number | null) => number;
    }
  >
> = {
  BOOKS: {
    sourceType: "BookReading",
    first: XpReason.BOOK_FINISHED,
    replay: XpReason.BOOK_REPLAYED,
    firstXp: bookFinishedXp,
  },
  GAMES: {
    sourceType: "GamePlaythrough",
    first: XpReason.GAME_FINISHED,
    replay: XpReason.GAME_REPLAYED,
    firstXp: gameFinishedXp,
  },
};

/** The XP rules of library writes, for the domains that publish entry events. */
@Injectable()
export class EntryXpListener {
  constructor(
    private readonly xp: XpService,
    private readonly achievements: AchievementService,
  ) {}

  /**
   * WORK_ADDED, the one-off DOMAIN_STARTED on a domain's first entry, and the
   * achievements an added work may unlock.
   */
  @OnEvent(EntryAddedEvent.NAME)
  async onEntryAdded(event: EntryAddedEvent): Promise<void> {
    await this.xp.award(event.userId, XpReason.WORK_ADDED, event.entryId);

    if (event.firstInDomain) {
      await this.xp.award(event.userId, XpReason.DOMAIN_STARTED, event.domain);
    }

    await this.achievements.evaluate(
      event.userId,
      ACHIEVEMENT_KEYS_ON_ENTRY_ADDED,
    );
  }

  /** A finished entry pays; one that leaves its finished status gives it back. */
  @OnEvent(EntryCompletionChangedEvent.NAME)
  async onEntryCompletionChanged(
    event: EntryCompletionChangedEvent,
  ): Promise<void> {
    const rule = COMPLETION_XP[event.domain];
    if (!rule) return;
    const { sourceType, reason } = rule;

    if (!event.completed) {
      await this.xp.revokeBySource(event.userId, sourceType, [event.entryId]);
      return;
    }

    await this.xp.award(event.userId, reason, event.entryId);
    const achievements = ACHIEVEMENT_KEYS_BY_XP_REASON[reason];
    if (achievements)
      await this.achievements.evaluate(event.userId, achievements);
  }

  /**
   * A finished cycle pays by the work's length, a replay half that; a cycle
   * that leaves its finished status gives its XP back.
   */
  @OnEvent(CycleCompletionChangedEvent.NAME)
  async onCycleCompletionChanged(
    event: CycleCompletionChangedEvent,
  ): Promise<void> {
    const rule = CYCLE_XP[event.domain];
    if (!rule) return;

    if (!event.completed) {
      await this.xp.revokeBySource(event.userId, rule.sourceType, [
        event.cycle.id,
      ]);
      return;
    }

    const first = rule.firstXp(event.workLength);
    const replay = event.cycle.number > 1;
    const reason = replay ? rule.replay : rule.first;
    await this.xp.award(
      event.userId,
      reason,
      event.cycle.id,
      replay ? replayXp(first) : first,
    );
    await this.achievements.evaluate(
      event.userId,
      ACHIEVEMENT_KEYS_BY_XP_REASON[reason],
    );
  }

  /**
   * Takes back the XP of everything the removal took: the entry (its
   * WORK_ADDED is sourced `Entry`), its rows and the user's review.
   */
  @OnEvent(EntryRemovedEvent.NAME)
  async onEntryRemoved(event: EntryRemovedEvent): Promise<void> {
    await this.xp.revokeBySource(event.userId, "Entry", [event.entryId]);

    for (const { model, ids } of event.removed) {
      await this.xp.revokeBySource(event.userId, model, ids);
    }
  }
}
