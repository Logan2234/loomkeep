import type { LibraryItemView } from "#lib/library/library-view.js";
import { m } from "#lib/paraglide/messages.js";
import type { IconName } from "#lib/types/icon-name.js";
import { formatDate, formatRating } from "#lib/ui/format.js";

/** Where a work stands, whatever its domain calls it. */
type LibraryStage = "todo" | "active" | "done" | "dropped";

const STAGES: Record<string, LibraryStage> = {
  PLANNED: "todo",
  BACKLOG: "todo",
  TO_READ: "todo",
  TO_LISTEN: "todo",
  COMPLETED: "done",
  READ: "done",
  LISTENED: "done",
  DROPPED: "dropped",
};

/** Statuses said before how far it got: they change what that means. */
const STATUS_ICONS: Record<string, IconName> = {
  REWATCHING: "refresh",
  ONGOING: "infinity",
  PAUSED: "pause",
};

const stageOf = (item: LibraryItemView): LibraryStage =>
  STAGES[item.status.value] ?? "active";

/** What a card, row or list says about a work beside its title. */
export interface CardLine {
  icon?: IconName;
  text: string;
  /** Set apart from the text: the line is about something else. */
  rating?: number;
}

const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" };

function finishedOn(iso: string): string {
  const thisYear = new Date(iso).getFullYear() === new Date().getFullYear();
  return m.library_card_finished({
    date: formatDate(iso, thisYear ? DAY : { ...DAY, year: "numeric" }),
  });
}

function statusLine(status: string, item: LibraryItemView): string {
  const position = item.position?.short;
  return position ? m.library_card_on_hold({ status, position }) : status;
}

export function cardLine(item: LibraryItemView): CardLine {
  const stage = stageOf(item);

  if (item.byline)
    return { text: item.byline, rating: item.rating ?? undefined };
  if (item.upcoming) return { text: m.media_upcoming() };

  if (stage === "done") {
    if (item.rating !== null) return { text: `★ ${formatRating(item.rating)}` };
    return {
      text: item.finishedAt ? finishedOn(item.finishedAt) : item.status.label,
    };
  }

  if (stage === "dropped") return { text: statusLine(item.status.label, item) };
  if (item.onHold)
    return {
      icon: item.onHold === "ghost" ? "ghost" : "pause",
      text: statusLine(
        item.onHold === "ghost"
          ? m.media_status_ghost()
          : m.media_status_paused(),
        item,
      ),
    };
  // Seen in full so far: the count says nothing more.
  if (item.status.value === "UP_TO_DATE")
    return { text: item.status.label, rating: item.rating ?? undefined };
  if (item.idle) return { icon: "hourglass", text: item.idle };
  const icon = STATUS_ICONS[item.status.value];
  if (icon) return { icon, text: statusLine(item.status.label, item) };
  return {
    text:
      item.position?.text ??
      (stage === "todo" ? item.length : null) ??
      item.status.label,
    // A count already fills the line.
    rating: item.progress ? undefined : (item.rating ?? undefined),
  };
}

/** The bar under a poster: a work under way, or one stopped on the way. */
export function cardBar(
  item: LibraryItemView,
): { percent: number; stopped: boolean } | null {
  const stage = stageOf(item);
  const percent = item.progress?.percent ?? 0;
  if (stage === "done" || percent <= 0 || percent >= 100) return null;
  return {
    percent,
    stopped:
      stage === "dropped" ||
      item.status.value === "PAUSED" ||
      item.onHold !== null,
  };
}
