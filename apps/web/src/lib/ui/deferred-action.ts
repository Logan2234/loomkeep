import { m } from "#lib/paraglide/messages.js";
import { toast } from "./toast-store.svelte.js";

export const UNDO_MS = 6000;

/** What a removal touches, and the writes that would collide with it. */
export type DeferredScope = "library" | "lists" | "reviews";

export interface DeferredAction {
  /**
   * Set when what is removed can be written again before the toast leaves:
   * the API client settles that scope before such a write.
   */
  scope?: DeferredScope;
  /** The toast's text, shown while the action can still be taken back. */
  message: string;
  /** Shows the action as done right away, e.g. takes the thing off screen. */
  hide: () => void;
  /** Shows things as they were, on "Undo". */
  restore: () => void;
  /**
   * Fires the action's `createApiMutation`, once the toast leaves; its
   * `onError` shows things as they were. With a scope, returns the call's
   * promise (`mutateAsync`).
   */
  commit: () => unknown;
}

interface Unsettled {
  scope: DeferredScope;
  flush: () => void;
  sent?: Promise<unknown>;
}
const unsettled = new Set<Unsettled>();

/**
 * Sends the removals of a scope still waiting behind their toast, and waits
 * for their answer: sent after a later write, they would delete what it just
 * saved. A refused removal says so itself and doesn't hold the write back.
 */
export async function settleDeferred(scope: DeferredScope): Promise<void> {
  await Promise.all(
    [...unsettled]
      .filter((action) => action.scope === scope)
      .map((action) => {
        action.flush();
        return action.sent;
      }),
  );
}

/**
 * Acts on screen now, calls the API once the undo toast leaves: "Undo" never
 * has to rebuild what was removed, so a removal that carried notes, votes or
 * dates comes back whole, and a send or a notice is never sent. The toast is
 * global, so the call still goes out after navigating away; a reload within
 * the delay leaves things as they were.
 */
export function deferUndoable(action: DeferredAction): {
  /** Takes the action back without "Undo", e.g. when the thing is re-added. */
  cancel: () => void;
  /** Takes the action now, e.g. before a change that depends on it. */
  flush: () => void;
} {
  let undone = false;
  const entry: Unsettled | null = action.scope
    ? { scope: action.scope, flush: () => toast.dismiss(id) }
    : null;
  if (entry) unsettled.add(entry);
  action.hide();
  const id = toast.show(
    action.message,
    "info",
    UNDO_MS,
    [
      {
        label: m.common_undo(),
        onSelect: () => {
          undone = true;
          action.restore();
        },
      },
    ],
    () => {
      const sent = undone ? undefined : action.commit();
      if (!entry) return;
      entry.sent = Promise.resolve(sent)
        .catch(() => {})
        .finally(() => unsettled.delete(entry));
    },
  );
  return {
    cancel: () => {
      undone = true;
      toast.dismiss(id);
    },
    flush: () => toast.dismiss(id),
  };
}
