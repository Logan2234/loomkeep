/** Columns of the home grid on a wide screen; a phone stacks the widgets instead. */
export const HOME_GRID_COLUMNS = 12;

/** Upper bounds the API enforces on a saved layout. */
export const HOME_LAYOUT_LIMITS = {
  widgets: 40,
  quickLinks: 20,
  maxRow: 400,
  maxHeight: 24,
  labelLength: 60,
  urlLength: 2048,
  noteLength: 1000,
  linkIconLength: 32,
} as const;

/**
 * Widget kinds. The web owns what each one renders and its size bounds; the
 * API only checks a saved layout names known kinds.
 */
export const HOME_WIDGET_TYPES = [
  "toWatch",
  "thisWeek",
  "gamesPlaying",
  "booksReading",
  "musicToListen",
  "podcastsToListen",
  "readingGoal",
  "activity",
  "quickLinks",
  "resume",
  "savedView",
  "listContent",
  "myLists",
  "dividerHorizontal",
  "dividerVertical",
  "note",
  "friendsPodium",
  "levelStreak",
  "favorites",
  "tonightPick",
  "onThisDay",
  "quickSearch",
  "myYear",
] as const;
export type HomeWidgetType = (typeof HOME_WIDGET_TYPES)[number];

/**
 * Orders a widget can sort its works in. Each kind offers the ones that mean
 * something for it, and the web maps them onto that kind's own sort.
 */
export const HOME_WIDGET_SORTS = [
  "recent",
  "title",
  "progress",
  "created",
  "size",
] as const;
export type HomeWidgetSort = (typeof HOME_WIDGET_SORTS)[number];

/**
 * How a works widget draws: a poster strip, rows (phone home only), or one
 * large work above the others (`toWatch` only).
 */
export const HOME_WIDGET_DISPLAYS = ["posters", "rows", "featured"] as const;
export type HomeWidgetDisplay = (typeof HOME_WIDGET_DISPLAYS)[number];

/**
 * An app screen (`kind: "app"`, with `id` a web navigation id) or any http(s)
 * address (`kind: "url"`, with `url` and `label`). Flat rather than a union:
 * the API describes it as one OpenAPI object.
 */
export const HOME_QUICK_LINK_KINDS = ["app", "url"] as const;
export type HomeQuickLinkKind = (typeof HOME_QUICK_LINK_KINDS)[number];
