import type { LeaderboardEntryDto } from "#lib/api/generated/contracts.js";

export interface Standing {
  rank: number;
  /** Who the gap is with: the one right above, or right below when leading. */
  rival: string | null;
  gap: number;
}

/** Where the viewer stands in the list, and how far from the next step. */
export function viewerStanding(
  entries: LeaderboardEntryDto[],
  outsideTop: LeaderboardEntryDto | null,
): Standing | null {
  // The one right above a viewer outside the list isn't known.
  if (outsideTop) return { rank: outsideTop.rank, rival: null, gap: 0 };

  const viewer = entries.find((entry) => entry.isViewer);
  if (!viewer) return null;

  const rival =
    viewer.rank === 1
      ? entries.find((entry) => !entry.isViewer)
      : entries.filter((entry) => entry.rank < viewer.rank).at(-1);

  return {
    rank: viewer.rank,
    rival: rival?.displayName ?? null,
    gap: rival ? Math.abs(rival.xp - viewer.xp) : 0,
  };
}
