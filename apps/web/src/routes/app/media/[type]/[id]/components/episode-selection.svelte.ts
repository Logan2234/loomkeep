import type {
  MediaDetailEpisodeDto,
  MediaDetailSeasonDto,
} from "#lib/api/generated/contracts.js";
import { onBackPress } from "#lib/shell/back-press.js";
import { followRangeDrag } from "./episode-range-drag";
import { selectionActions, selectionRange, type EpisodeTab } from "./episodes";

/**
 * The episodes ticked for a bulk action: it survives changing tabs, and goes
 * with the mode. Call it while a component initialises.
 */
export function createEpisodeSelection({
  seasons,
  activeTab,
  now,
  list,
  edges,
}: {
  seasons: () => MediaDetailSeasonDto[];
  activeTab: () => EpisodeTab | null;
  now: () => Date;
  /** The open tab's rows. */
  list: () => HTMLElement | undefined;
  /** What the rows scroll between while a drag ticks them. */
  edges: () => { top: number; bottom: number };
}) {
  let active = $state(false);
  let picked = $state.raw<ReadonlySet<string>>(new Set());
  let lastToggled: string | null = null;
  // A held row enters the mode; sliding without lifting ticks the whole range
  // from it. What was ticked before the gesture stays ticked.
  let stopDrag: (() => void) | null = $state(null);

  const episodesById = $derived(
    new Map<string, MediaDetailEpisodeDto>(
      seasons().flatMap((s) =>
        s.episodes.flatMap((e) => (e.id ? [[e.id, e] as const] : [])),
      ),
    ),
  );
  const actions = $derived(
    selectionActions(
      [...picked].flatMap((id) => episodesById.get(id) ?? []),
      now(),
    ),
  );

  function exit() {
    stopDrag?.();
    stopDrag = null;
    active = false;
    picked = new Set();
    lastToggled = null;
  }

  $effect(() => (active ? onBackPress(exit) : undefined));

  // Must be listening before the gesture starts: only then may it stop the
  // page scrolling under a finger that's ticking rows.
  $effect(() => {
    const rows = list();
    if (!rows) return;

    const hold = (e: TouchEvent) => {
      if (stopDrag && e.cancelable) e.preventDefault();
    };

    rows.addEventListener("touchmove", hold, { passive: false });
    return () => rows.removeEventListener("touchmove", hold);
  });

  return {
    get active() {
      return active;
    },
    get picked() {
      return picked;
    },
    /** What the ticked episodes can be made: watched, rewatched, unwatched. */
    get actions() {
      return actions;
    },
    /** A finger is ticking rows: the page keeps still. */
    get dragging() {
      return !!stopDrag;
    },
    exit,

    toggle(id: string, range: boolean) {
      const tab = activeTab();

      if (range && lastToggled && tab) {
        picked = new Set([
          ...picked,
          ...selectionRange(tab.episodes, lastToggled, id, now()),
        ]);
      } else {
        const next = new Set(picked);
        if (!next.delete(id)) next.add(id);
        picked = next;
      }

      active = true;
      lastToggled = id;
    },

    startDrag(pressed: HTMLElement) {
      const anchor = pressed.dataset.episodeRow;
      const rows = list();
      if (!anchor || !rows) return;
      const before = picked;

      const extend = (id: string) => {
        const tab = activeTab();
        if (!tab) return;
        picked = new Set([
          ...before,
          ...selectionRange(tab.episodes, anchor, id, now()),
        ]);
        lastToggled = id;
      };

      active = true;
      extend(anchor);
      stopDrag = followRangeDrag({
        list: rows,
        edges,
        rowAt: (target) =>
          target.closest<HTMLElement>("[data-episode-row]")?.dataset
            .episodeRow ?? null,
        onOver: extend,
        onEnd: () => (stopDrag = null),
      });
    },
  };
}
