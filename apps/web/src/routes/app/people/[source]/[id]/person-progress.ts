import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
import { STATUS_LOOKS } from "#lib/constants/status-looks.js";
import { m } from "#lib/paraglide/messages.js";

const WORDS = {
  MEDIA: [m.media_saga_progress_one, m.media_saga_progress_many],
  BOOKS: [m.book_saga_progress_one, m.book_saga_progress_many],
  GAMES: [m.game_saga_progress_one, m.game_saga_progress_many],
  MUSIC: [m.music_discography_progress_one, m.music_discography_progress_many],
};

/**
 * How much of a person's tab the viewer has been through: short films and
 * announcements aside. Null before the first one: a bare bar would only tell
 * them they haven't started.
 */
export function personProgress(
  works: CreatorWorkDto[],
): { title: string; text: string | null; share: number; done: boolean } | null {
  const counted = works.filter((w) => w.kind !== "SHORT" && !w.upcoming);
  const toneOf = (w: CreatorWorkDto) =>
    w.status && STATUS_LOOKS[w.domain][w.status].tone;
  const seen = counted.filter((w) => toneOf(w) === "done").length;
  if (seen === 0) return null;

  const total = counted.length;
  const left = total - seen;
  const [one, many] = WORDS[counted[0].domain];
  // What's under way, else the latest one planned: the works come oldest first.
  const next =
    counted.findLast((w) => toneOf(w) === "active") ??
    counted.findLast((w) => toneOf(w) === "idle");

  return {
    title: (seen === 1 ? one : many)({ seen, total }),
    text:
      left === 0
        ? null
        : next
          ? m.creator_progress_left_with({ count: left, title: next.title })
          : m.creator_progress_left({ count: left }),
    share: seen / total,
    done: left === 0,
  };
}
