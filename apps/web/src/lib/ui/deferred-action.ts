import { m } from "#lib/paraglide/messages.js";
import { toast } from "./toast-store.svelte.js";

export const UNDO_MS = 6000;

export interface DeferredAction {
  /** The toast's text, shown while the action can still be taken back. */
  message: string;
  /** Shows the action as done right away, e.g. takes the thing off screen. */
  hide: () => void;
  /** Shows things as they were, on "Undo". */
  restore: () => void;
  /**
   * Fires the action's `createApiMutation`, once the toast leaves; its
   * `onError` shows things as they were.
   */
  commit: () => void;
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
      if (!undone) action.commit();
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
