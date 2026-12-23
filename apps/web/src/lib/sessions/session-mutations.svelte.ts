import type { FinishSessionTimerDto } from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { finishSessionTimer } from "#lib/api/session-timer.js";
import { m } from "#lib/paraglide/messages.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import type { QueryKey } from "@tanstack/svelte-query";
import type {
  CreateSessionLike,
  CycleLike,
  SessionDomainAdapter,
  SessionLike,
  SessionSummaryLike,
  UpdateSessionLike,
} from "./session-domain.js";

interface SessionMutationsOptions {
  entryId: () => string;
  detailKey: () => QueryKey;
  /** A session was saved, from the form or the timer. */
  onAdded: () => void;
  onUpdated: () => void;
  onRemoved: () => void;
  onRestored: () => void;
}

/** What changes the sessions of a book or a game, a removal with its undo. */
export function createSessionMutations<
  S extends SessionLike,
  C extends CycleLike,
  Sum extends SessionSummaryLike<S>,
  Create extends CreateSessionLike,
  Update extends UpdateSessionLike,
>(
  domain: SessionDomainAdapter<S, C, Sum, Create, Update>,
  opts: SessionMutationsOptions,
) {
  // Everything a session changes, besides the timer.
  const changed = (progression = true) =>
    invalidate.session(
      domain.keys.root(opts.entryId()),
      opts.detailKey(),
      domain.keys.stats(),
      { progression },
    );

  const createMut = createApiMutation<Create, unknown>(() => ({
    mutate: (body) => domain.api.create(opts.entryId(), body),
    invalidates: changed(),
    onSuccess: opts.onAdded,
    successToast: m.session_saved(),
    errorToast: true,
  }));

  const finishTimerMut = createApiMutation<FinishSessionTimerDto, void>(() => ({
    mutate: finishSessionTimer,
    invalidates: invalidate.all(invalidate.sessionTimer(), changed()),
    onSuccess: opts.onAdded,
    successToast: m.session_timer_saved(),
    errorToast: true,
  }));

  const updateMut = createApiMutation<{ id: string; body: Update }, unknown>(
    () => ({
      mutate: ({ id, body }) => domain.api.update(id, body),
      invalidates: changed(false),
      onSuccess: opts.onUpdated,
      successToast: m.session_saved(),
      errorToast: true,
    }),
  );

  const restoreMut = createApiMutation<Create, unknown>(() => ({
    mutate: (body) => domain.api.create(opts.entryId(), body),
    invalidates: changed(),
    onSuccess: opts.onRestored,
    successToast: m.session_restored(),
    errorToast: true,
  }));

  const deleteMut = createApiMutation<S, void>(() => ({
    mutate: (session) => domain.api.remove(session.id),
    invalidates: changed(),
    onSuccess: (_, session) => {
      opts.onRemoved();
      toast.action(
        m.session_deleted(),
        {
          label: m.common_undo(),
          onSelect: () =>
            restoreMut.mutate({
              durationMinutes: session.durationMinutes,
              occurredAt: session.occurredAt,
              notes: session.notes,
              ...domain.restoreBody(session),
            } as Create),
        },
        "success",
      );
    },
    errorToast: true,
  }));

  return { createMut, finishTimerMut, updateMut, deleteMut };
}
