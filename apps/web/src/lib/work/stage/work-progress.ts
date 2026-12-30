import type { WorkFriendsDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { friendLine, positionOf } from "#lib/social/work-friends.js";
import { formatRuntime } from "#lib/ui/format.js";
import type { WorkDomain } from "@loomkeep/shared/catalog";
import { profilePath } from "@loomkeep/shared/rules";

/** A friend standing on the bar. */
export interface ProgressFriend {
  id: string;
  username: string;
  avatarUrl: string | null;
  href: string;
  label: string;
  /** 0 to 1. */
  at: number;
}

export interface ProgressMark {
  label: string;
  /** 0 to 1. */
  at: number;
}

/** Room for a mark's length in words, "Normal, 132 h 04". */
const MARK_WIDTH = 110;
/** From here on, a length is aligned on the bar's end. */
export const MARK_AT_END = 0.94;

/** Whether each length fits under its own mark, on a bar `width` wide. */
export function marksFit(marks: ProgressMark[], width: number): boolean {
  const spans = marks
    .map(({ at }) =>
      at >= MARK_AT_END ? width - MARK_WIDTH : at * width - MARK_WIDTH / 2,
    )
    .sort((a, b) => a - b);
  return spans.every((start, i) =>
    i === 0 ? start >= 0 : start - spans[i - 1] >= MARK_WIDTH,
  );
}

/**
 * The friends with a place along the work. A game counts in hours, so its bar
 * says how many stand for the whole of it.
 */
export function friendsOnBar(
  domain: WorkDomain,
  data: WorkFriendsDto | undefined,
  fullMinutes?: number,
): ProgressFriend[] {
  if (!data) return [];
  return data.friends.flatMap((friend) => {
    const at =
      fullMinutes && friend.playtimeMinutes
        ? Math.min(1, friend.playtimeMinutes / fullMinutes)
        : positionOf(domain, data, friend);
    return at === null
      ? []
      : [
          {
            id: friend.user.id,
            username: friend.user.username,
            avatarUrl: friend.user.avatarUrl,
            href: profilePath(friend.user.username),
            label: `${friend.user.displayName}, ${friendLine(domain, data, friend)}`,
            at,
          },
        ];
  });
}

interface TimeToBeat {
  hastilyMin: number | null;
  normallyMin: number | null;
  completelyMin: number | null;
}

/** A game's bar: how long it is as a whole, and the usual lengths on the way. */
export function gameScale(
  time: TimeToBeat | null,
): { fullMinutes: number; marks: ProgressMark[] } | null {
  if (!time) return null;
  const known = (
    [
      [m.work_mark_rushed, time.hastilyMin],
      [m.work_mark_normal, time.normallyMin],
      [m.work_mark_complete, time.completelyMin],
    ] as const
  ).flatMap(([label, minutes]) => (minutes ? [{ label, minutes }] : []));
  if (known.length === 0) return null;

  const fullMinutes = Math.max(...known.map((k) => k.minutes));
  return {
    fullMinutes,
    marks: known.map((k) => ({
      at: k.minutes / fullMinutes,
      label: k.label({ time: formatRuntime(k.minutes) }),
    })),
  };
}
