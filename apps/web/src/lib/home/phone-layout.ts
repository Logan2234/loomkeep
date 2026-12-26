import type {
  HomePhoneLayoutBody,
  HomePhoneWidgetBody,
} from "#lib/api/generated/contracts.js";
import { isUiV2 } from "#lib/shell/ui-version.js";
import type { HomeWidgetType } from "@loomkeep/shared/contracts";
import type { BoxSize } from "./sizing";
import {
  HOME_WIDGETS,
  isFilled,
  isUntitled,
  isWidgetShown,
  rowsToPixels,
  type HomeGate,
} from "./widgets";

// The phone home is its own page, apart from the desktop grid: one column, in
// reading order. It starts with a poster shelf per domain, then the week's
// releases; everything else is added from its editor.
const PHONE_DEFAULT: HomeWidgetType[] = [
  "toWatch",
  "gamesPlaying",
  "booksReading",
  "musicToListen",
  "thisWeek",
];

/** Kinds a phone can show: a single column has nothing to divide vertically. */
export const PHONE_WIDGET_TYPES: readonly HomeWidgetType[] = (
  Object.keys(HOME_WIDGETS) as HomeWidgetType[]
).filter((type) => type !== "dividerVertical");

/** Works widgets a phone draws as posters or rows, at the user's choice. */
export const PHONE_DISPLAY_TYPES: readonly HomeWidgetType[] = [
  "toWatch",
  "gamesPlaying",
  "booksReading",
  "musicToListen",
  "podcastsToListen",
  "savedView",
  "listContent",
  "favorites",
];

export function defaultPhoneLayout(gate: HomeGate): HomePhoneWidgetBody[] {
  return PHONE_DEFAULT.filter((type) => isWidgetShown(type, gate)).map(
    (type) => ({
      id: type,
      type,
      ...(type === "toWatch" && isUiV2()
        ? { config: { display: "featured" as const } }
        : {}),
    }),
  );
}

/**
 * The widgets the phone home shows: stored or default, gated. A stored page
 * left with nothing to show falls back to the default — never an empty home.
 */
export function resolvePhoneLayout(
  stored: HomePhoneLayoutBody | null | undefined,
  gate: HomeGate,
): HomePhoneWidgetBody[] {
  const shown = (stored?.widgets ?? []).filter(
    (widget) =>
      PHONE_WIDGET_TYPES.includes(widget.type) &&
      isWidgetShown(widget.type, gate),
  );
  return shown.some((widget) => widget.type !== "dividerHorizontal")
    ? shown
    : defaultPhoneLayout(gate);
}

// A shelf of posters with their title, meta and button; three rows otherwise.
const POSTERS_HEIGHT = 340;
const ROWS_HEIGHT = 238;
// The large poster, its button, then the others and their page dots.
const FEATURED_HEIGHT = 452;

const isFeatured = (widget: HomePhoneWidgetBody) =>
  isUiV2() &&
  widget.type === "toWatch" &&
  widget.config?.display === "featured";

// On the page itself, a V2 block has none of the padding sizing.ts takes off
// its width; on a ground, it does.
const V2_DROPPED_WIDTH = 34;

/** The room a widget gets on the phone home, which it lays itself out in. */
export function phoneWidgetSize(
  widget: HomePhoneWidgetBody,
  columnWidth: number,
): BoxSize {
  const width =
    isUiV2() && !isFilled(widget.type)
      ? columnWidth + V2_DROPPED_WIDTH
      : columnWidth;
  if (isFeatured(widget)) return { width, height: FEATURED_HEIGHT };

  if (PHONE_DISPLAY_TYPES.includes(widget.type)) {
    return {
      width,
      height: widget.config?.display === "rows" ? ROWS_HEIGHT : POSTERS_HEIGHT,
    };
  }

  return { width, height: rowsToPixels(HOME_WIDGETS[widget.type].initial.h) };
}

// A poster shelf sits on the page without its block's 18px top and bottom
// padding (app.css, .panel-body:has(.panel-bleed)); the sizing still counts
// them, so its box gives them back. No V2 block has them, and the widgets
// without a title never did.
const SHELF_DROPPED_PADDING = 36;

/** The height of a widget's box in the phone column. */
export function phoneBoxHeight(
  widget: HomePhoneWidgetBody,
  width: number,
): number {
  const { height } = phoneWidgetSize(widget, width);
  const bare =
    (isUiV2() && !isUntitled(widget.type) && !isFilled(widget.type)) ||
    (PHONE_DISPLAY_TYPES.includes(widget.type) &&
      widget.config?.display !== "rows");
  return bare ? height - SHELF_DROPPED_PADDING : height;
}

/**
 * Blocks the V2 draws only as tall as what they show: without a frame, the
 * height kept for a list with one line reads as a hole in the page.
 */
export const isContentSized = (type: HomeWidgetType): boolean =>
  type === "quickLinks" ||
  type === "note" ||
  (isUiV2() &&
    (PHONE_DISPLAY_TYPES.includes(type) ||
      type === "thisWeek" ||
      type === "resume" ||
      type === "onThisDay" ||
      type === "myLists"));
