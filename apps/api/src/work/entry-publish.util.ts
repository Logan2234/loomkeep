import type { Domain } from "@loomkeep/shared/enums";
import type { EventEmitter2 } from "@nestjs/event-emitter";
import type { EntryActivityTarget } from "./entry-lifecycle.util";
import {
  CycleCompletionChangedEvent,
  EntryCompletionChangedEvent,
  EntryStatusChangedEvent,
} from "./entry.events";

interface EntryState {
  status: string;
  favorite: boolean;
}

/** Tells social what a write did to the entry's status and favourite. */
export async function publishStatusChange(
  eventBus: EventEmitter2,
  target: EntryActivityTarget,
  before: EntryState | null,
  after: EntryState,
): Promise<void> {
  await eventBus.emitAsync(
    EntryStatusChangedEvent.NAME,
    new EntryStatusChangedEvent(target, {
      prevStatus: before?.status ?? null,
      nextStatus: after.status,
      prevFavorite: before?.favorite ?? false,
      nextFavorite: after.favorite,
    }),
  );
}

/**
 * Publishes an entry reaching its domain's finished status, or leaving it.
 * Resolves whether it was a finish.
 */
export async function publishCompletionChange(
  eventBus: EventEmitter2,
  entry: { userId: string; domain: Domain; entryId: string },
  wasCompleted: boolean,
  isCompleted: boolean,
): Promise<boolean> {
  if (wasCompleted === isCompleted) return false;

  await eventBus.emitAsync(
    EntryCompletionChangedEvent.NAME,
    new EntryCompletionChangedEvent(
      entry.userId,
      entry.domain,
      entry.entryId,
      isCompleted,
    ),
  );
  return isCompleted;
}

/**
 * Publishes a cycle (a reading, a playthrough) finished, or reopened, with
 * the work's catalogued length: gamification pays a finish by it. Resolves
 * whether it was a finish.
 */
export async function publishCycleCompletionChange(
  eventBus: EventEmitter2,
  target: {
    userId: string;
    domain: Domain;
    cycle: { id: string; number: number };
  },
  wasCompleted: boolean,
  isCompleted: boolean,
  readWorkLength: () => Promise<number | null>,
): Promise<boolean> {
  if (wasCompleted === isCompleted) return false;

  await eventBus.emitAsync(
    CycleCompletionChangedEvent.NAME,
    new CycleCompletionChangedEvent(
      target.userId,
      target.domain,
      target.cycle,
      isCompleted,
      await readWorkLength(),
    ),
  );
  return isCompleted;
}
