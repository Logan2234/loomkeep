import type { SessionTimerDto } from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { keys } from "#lib/api/keys.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import {
  cancelSessionTimer,
  getSessionTimer,
  pauseSessionTimer,
  resumeSessionTimer,
  startSessionTimer,
} from "#lib/api/session-timer.js";
import { page } from "$app/state";
import type { SessionDomain } from "@loomkeep/shared/contracts";
import { untrack } from "svelte";

interface SessionTimerOptions {
  domain: SessionDomain;
  /** Undefined while the work isn't tracked. */
  entryId: string | undefined;
  onFinish: (elapsedSeconds: number) => void;
  onCancelled?: () => void;
}

/** The account's one session timer, seen from a work's page. */
export function createSessionTimer(options: () => SessionTimerOptions) {
  let elapsedSeconds = $state(0);
  const timerQuery = createApiQuery(() => ({
    key: keys.sessionTimer.current(),
    fetch: getSessionTimer,
  }));
  const timer = $derived(timerQuery.data as SessionTimerDto | null);
  const isHere = $derived(
    timer?.domain === options().domain && timer.entryId === options().entryId,
  );

  $effect(() => {
    const current = timer;
    elapsedSeconds = current?.elapsedSeconds ?? 0;
    if (!current || current.pausedAt) return;
    const interval = window.setInterval(() => elapsedSeconds++, 1000);
    return () => window.clearInterval(interval);
  });

  const startMut = createApiMutation<void, SessionTimerDto>(() => ({
    mutate: () =>
      startSessionTimer({
        domain: options().domain,
        entryId: options().entryId!,
      }),
    invalidates: invalidate.sessionTimer(),
    errorToast: true,
  }));
  const pauseMut = createApiMutation<void, SessionTimerDto>(() => ({
    mutate: pauseSessionTimer,
    invalidates: invalidate.sessionTimer(),
    onSuccess: (paused) => options().onFinish(paused.elapsedSeconds),
    errorToast: true,
  }));
  const togglePauseMut = createApiMutation<boolean, SessionTimerDto>(() => ({
    mutate: (paused) => (paused ? resumeSessionTimer() : pauseSessionTimer()),
    invalidates: invalidate.sessionTimer(),
    errorToast: true,
  }));
  const cancelMut = createApiMutation<void, void>(() => ({
    mutate: cancelSessionTimer,
    invalidates: invalidate.sessionTimer(),
    onSuccess: () => options().onCancelled?.(),
    errorToast: true,
  }));

  function finish() {
    if (!timer) return;
    if (timer.pausedAt) options().onFinish(elapsedSeconds);
    else pauseMut.mutate();
  }

  // The Android widget's stop button on a book (`?finishSession`): opens the
  // form asking for the pages read, once per link.
  let finishRequested = false;
  $effect(() => {
    if (!page.url.searchParams.has("finishSession")) return;
    if (!isHere || finishRequested) return;
    finishRequested = true;
    untrack(finish);
  });

  return {
    /** Running (or paused) on this work, on another one, or not at all. */
    get state(): "idle" | "here" | "elsewhere" {
      return !timer ? "idle" : isHere ? "here" : "elsewhere";
    },
    get elapsedSeconds() {
      return elapsedSeconds;
    },
    get paused() {
      return !!timer?.pausedAt;
    },
    get busy() {
      return (
        startMut.loading ||
        pauseMut.loading ||
        togglePauseMut.loading ||
        cancelMut.loading
      );
    },
    start: () => startMut.mutate(),
    toggle: () => togglePauseMut.mutate(!!timer?.pausedAt),
    finish,
    cancel: () => cancelMut.mutate(),
  };
}

export type SessionTimer = ReturnType<typeof createSessionTimer>;

export function formatClock(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`
    : `${minutes}:${String(rest).padStart(2, "0")}`;
}
