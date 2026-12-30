import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";

/** One time a title was seen to the end. */
export interface PastViewing {
  id: string;
  /** Null when nothing says when. */
  at: string | null;
  first: boolean;
  /** The entry's own viewing goes with its status, not from here. */
  removable: boolean;
}

/**
 * Every time a title was seen to the end, the latest first and what has no date
 * last. The oldest is the first viewing, whichever row holds it: a past
 * rewatch may be added with an earlier date than the entry's own.
 */
export function pastViewings(
  entry: Pick<LibraryEntryDto, "firstFinishedAt" | "replays" | "timesSeen">,
): PastViewing[] {
  const replays = entry.replays.map(({ id, finishedAt }) => ({
    id,
    at: finishedAt,
    removable: true,
  }));
  const own =
    entry.timesSeen > entry.replays.length
      ? [
          {
            id: "own",
            at: entry.firstFinishedAt,
            removable: false,
          },
        ]
      : [];

  return [...replays, ...own]
    .toSorted((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))
    .map((viewing, i, all) => ({ ...viewing, first: i === all.length - 1 }));
}
