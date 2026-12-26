import type {
  HomeLayoutBody,
  HomeWidgetBody,
} from "#lib/api/generated/contracts.js";
import { isUiV2 } from "#lib/shell/ui-version.js";
import type { HomeWidgetType } from "@loomkeep/shared/contracts";
import { HOME_GRID_COLUMNS } from "@loomkeep/shared/contracts";
import { compact } from "./grid";
import { DEFAULT_QUICK_LINKS } from "./quick-links";
import {
  HOME_WIDGETS,
  isDivider,
  isWidgetShown,
  type HomeGate,
} from "./widgets";

const SEARCH_HEIGHT = 1;

type Cell = [type: HomeWidgetType, size: number];

interface DefaultPage {
  /** Whether the search runs across the top. */
  search?: boolean;
  mainColumns: number;
  /** Each row shares the main columns between its widgets by weight. */
  rows: (gate: HomeGate) => { h: number; cells: Cell[] }[];
  /** Stacked beside the rows, which they never interleave with. */
  sidebar: Cell[];
  /** Across the page, under both. */
  footer?: Cell;
  config: Partial<Record<HomeWidgetType, HomeWidgetBody["config"]>>;
}

// A row missing a widget (its domain turned off) lets the others fill it. "Il
// y a un an" needs no domain: the third row is never empty, and "Ce soir ?" (6
// columns at most) never has to stretch over 9 alone.
const V1_PAGE: DefaultPage = {
  search: true,
  mainColumns: 9,
  rows: () => [
    { h: 6, cells: [["toWatch", 1]] },
    {
      h: 5,
      cells: [
        ["gamesPlaying", 2],
        ["booksReading", 1],
      ],
    },
    {
      h: 5,
      cells: [
        ["musicToListen", 1],
        ["tonightPick", 1],
        ["onThisDay", 1],
      ],
    },
    { h: 6, cells: [["activity", 1]] },
  ],
  sidebar: [
    ["levelStreak", 3],
    ["thisWeek", 5],
    ["readingGoal", 3],
    ["quickLinks", 6],
  ],
  config: { quickLinks: { links: DEFAULT_QUICK_LINKS } },
};

const V2_PAGE: DefaultPage = {
  mainColumns: 8,
  // Without the activity of friends, the music fills the main column rather
  // than leaving the sidebar far longer.
  rows: (gate) => [
    { h: 8, cells: [["toWatch", 1]] },
    {
      h: 5,
      cells: [
        ["gamesPlaying", 1],
        ["booksReading", 1],
      ],
    },
    gate.socialEnabled
      ? { h: 7, cells: [["activity", 1]] }
      : { h: 5, cells: [["musicToListen", 1]] },
  ],
  sidebar: [
    ["levelStreak", 3],
    ["thisWeek", 5],
    // The three that share a ground stay together.
    ["readingGoal", 3],
    ["tonightPick", 5],
    ["musicToListen", 4],
  ],
  footer: ["quickLinks", 3],
  config: {
    toWatch: { display: "featured" },
    quickLinks: { links: DEFAULT_QUICK_LINKS },
  },
};

/**
 * The page a user gets until they edit it: a wide main column and a narrow
 * sidebar, under the search in the V1. Built, not stored: it follows the
 * domains they turn on and off, and whatever the default becomes later.
 */
export function defaultHomeLayout(gate: HomeGate): HomeWidgetBody[] {
  const { search, mainColumns, rows, sidebar, footer, config } = isUiV2()
    ? V2_PAGE
    : V1_PAGE;
  const widgets: HomeWidgetBody[] = [];

  const place = (
    type: HomeWidgetType,
    cell: { x: number; y: number; w: number; h: number },
  ) => {
    widgets.push({
      id: type,
      type,
      ...cell,
      ...(config[type] ? { config: config[type] } : {}),
    });
  };

  const top = search ? SEARCH_HEIGHT : 0;
  if (search)
    place("quickSearch", { x: 0, y: 0, w: HOME_GRID_COLUMNS, h: top });
  let y = top;

  for (const row of rows(gate)) {
    const cells = row.cells.filter(([type]) => isWidgetShown(type, gate));
    const total = cells.reduce((sum, [, weight]) => sum + weight, 0);
    let x = 0;
    cells.forEach(([type, weight], i) => {
      const w =
        i === cells.length - 1
          ? mainColumns - x
          : Math.round((mainColumns * weight) / total);
      place(type, { x, y, w, h: row.h });
      x += w;
    });
    if (cells.length > 0) y += row.h;
  }

  let sideY = top;

  for (const [type, h] of sidebar) {
    if (!isWidgetShown(type, gate)) continue;
    if (widgets.some((widget) => widget.type === type)) continue;
    place(type, {
      x: mainColumns,
      y: sideY,
      w: HOME_GRID_COLUMNS - mainColumns,
      h,
    });
    sideY += h;
  }

  if (footer) {
    const [type, h] = footer;
    place(type, { x: 0, y: Math.max(y, sideY), w: HOME_GRID_COLUMNS, h });
  }

  return widgets;
}

/** Pulls a widget back inside its kind's size bounds and the grid. */
function clampWidget(widget: HomeWidgetBody): HomeWidgetBody {
  const { min, max } = HOME_WIDGETS[widget.type];
  const w = Math.min(Math.max(widget.w, min.w), max.w);
  const h = Math.min(Math.max(widget.h, min.h), max.h);
  return {
    ...widget,
    w,
    h,
    x: Math.min(Math.max(widget.x, 0), HOME_GRID_COLUMNS - w),
  };
}

const shownOn = (widgets: HomeWidgetBody[], gate: HomeGate) =>
  compact(widgets.filter((w) => isWidgetShown(w.type, gate)).map(clampWidget));

/**
 * The widgets the home page shows: stored or default, gated, then compacted.
 * A stored page left with nothing to show (every widget's domain turned off,
 * only dividers) falls back to the default one — the home page is never
 * empty.
 */
export function resolveHomeLayout(
  stored: HomeLayoutBody | null | undefined,
  gate: HomeGate,
): HomeWidgetBody[] {
  const widgets = shownOn(stored?.widgets ?? [], gate);
  return widgets.some((w) => !isDivider(w.type))
    ? widgets
    : shownOn(defaultHomeLayout(gate), gate);
}

/**
 * Stored widgets the page can't show right now (a domain turned off, social
 * disabled). The editor saves them back untouched, so turning the domain on
 * again brings them back where they were. A kind that no longer exists is
 * left out: the API would refuse the whole layout over it.
 */
export function hiddenWidgets(
  stored: HomeLayoutBody | null | undefined,
  gate: HomeGate,
): HomeWidgetBody[] {
  return (stored?.widgets ?? []).filter(
    (w) => w.type in HOME_WIDGETS && !isWidgetShown(w.type, gate),
  );
}
