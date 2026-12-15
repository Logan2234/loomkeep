/** The statuses an entry can be corrected to: every other one. */
export function getStatusCorrections<T extends string>(
  statuses: readonly T[],
  current: T,
): T[] {
  return statuses.filter((status) => status !== current);
}

/**
 * The corrections, less the reset to the to-do status while a cycle in
 * progress has sessions: a game being played can't return to the backlog.
 */
export function cycleAwareStatusCorrections<T extends string>(
  statuses: readonly T[],
  current: T,
  resetStatus: T,
  cycles: readonly { status: string; sessionCount: number }[],
): T[] {
  const hasActiveSessions = cycles.some(
    (cycle) => cycle.status === "ACTIVE" && cycle.sessionCount > 0,
  );
  return getStatusCorrections(statuses, current).filter(
    (status) => status !== resetStatus || !hasActiveSessions,
  );
}
