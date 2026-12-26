import { tonightLook, type BoxSize } from "#lib/home/sizing.js";
import { m } from "#lib/paraglide/messages.js";
import { isUiV2 } from "#lib/shell/ui-version.js";
import type { IconName } from "#lib/types/icon-name.js";
import type {
  HomeWidgetSort,
  HomeWidgetType,
} from "@loomkeep/shared/contracts";
import { HOME_GRID_COLUMNS } from "@loomkeep/shared/contracts";
import { Domain } from "@loomkeep/shared/enums";

/** What decides whether a widget can show on this deployment, for this user. */
export interface HomeGate {
  isDomainEnabled: (domain: Domain) => boolean;
  socialEnabled: boolean;
  gamificationEnabled: boolean;
  chatEnabled: boolean;
  isAdmin: boolean;
}

/** In grid cells: `w` columns out of 12, `h` rows of {@link HOME_ROW_HEIGHT}. */
interface CellSize {
  w: number;
  h: number;
}

interface HomeWidgetDef {
  type: HomeWidgetType;
  icon: IconName;
  title: () => string;
  description: () => string;
  min: CellSize;
  max: CellSize;
  /** Size a widget gets when added from the catalog. */
  initial: CellSize;
  /** Can sit on the page more than once, each copy with its own settings. */
  repeatable?: boolean;
  /** Shown in the catalog as "Bientôt", not addable yet. */
  comingSoon?: boolean;
  /** Has settings beyond its size and place. */
  configurable?: boolean;
  /** The orders its settings offer, the first one being the default. */
  sorts?: HomeWidgetSort[];
  available: (gate: HomeGate) => boolean;
}

// One row is a quick link's height — the smallest thing a widget shows.
export const HOME_ROW_HEIGHT = 40;
export const HOME_GAP = 16;
/**
 * Below this width the page stacks the widgets instead of placing them: 12
 * columns would each be narrower than a poster's caption.
 */
export const HOME_GRID_MIN_WIDTH = 840;

/** A widget's width in pixels on a grid `gridWidth` wide. */
export const columnsToPixels = (w: number, gridWidth: number): number => {
  const column =
    (gridWidth - (HOME_GRID_COLUMNS - 1) * HOME_GAP) / HOME_GRID_COLUMNS;
  return w * column + (w - 1) * HOME_GAP;
};

/** A widget's height in pixels, `h` rows plus the gaps between them. */
export const rowsToPixels = (h: number): number =>
  h * HOME_ROW_HEIGHT + (h - 1) * HOME_GAP;

const always = () => true;
const domain = (d: Domain) => (gate: HomeGate) => gate.isDomainEnabled(d);

export const HOME_WIDGETS: Record<HomeWidgetType, HomeWidgetDef> = {
  toWatch: {
    type: "toWatch",
    icon: "tv",
    title: () =>
      isUiV2()
        ? m.home_title_to_watch()
        : `${m.common_Media()} · ${m.home_media_to_watch()}`,
    description: () => m.home_widget_to_watch_description(),
    min: { w: 3, h: 4 },
    max: { w: 12, h: 8 },
    initial: { w: 9, h: 6 },
    configurable: true,
    available: domain(Domain.MEDIA),
  },
  thisWeek: {
    type: "thisWeek",
    icon: "calendar",
    title: () => m.common_this_week(),
    description: () => m.home_widget_this_week_description(),
    min: { w: 3, h: 3 },
    max: { w: 8, h: 10 },
    initial: { w: 3, h: 5 },
    available: domain(Domain.MEDIA),
  },
  resume: {
    type: "resume",
    icon: "hourglass",
    title: () => m.home_widget_resume_title(),
    description: () => m.home_widget_resume_description(),
    min: { w: 3, h: 4 },
    max: { w: 12, h: 8 },
    initial: { w: 6, h: 6 },
    available: domain(Domain.MEDIA),
  },
  gamesPlaying: {
    type: "gamesPlaying",
    icon: "gamepad",
    title: () =>
      isUiV2()
        ? m.home_title_games()
        : `${m.common_Games()} · ${m.home_games_playing()}`,
    description: () => m.home_widget_games_description(),
    min: { w: 3, h: 4 },
    max: { w: 12, h: 8 },
    initial: { w: 6, h: 5 },
    configurable: true,
    sorts: ["recent", "title", "progress"],
    available: domain(Domain.GAMES),
  },
  booksReading: {
    type: "booksReading",
    icon: "book",
    title: () =>
      isUiV2()
        ? m.home_title_books()
        : `${m.common_Books()} · ${m.home_books_reading()}`,
    description: () => m.home_widget_books_description(),
    min: { w: 3, h: 3 },
    max: { w: 12, h: 8 },
    initial: { w: 3, h: 5 },
    configurable: true,
    sorts: ["recent", "title", "progress"],
    available: domain(Domain.BOOKS),
  },
  readingGoal: {
    type: "readingGoal",
    icon: "gauge",
    title: () => m.reading_goal_title(),
    description: () => m.home_widget_reading_goal_description(),
    min: { w: 2, h: 3 },
    // As wide as the V2's sidebar.
    get max() {
      return { w: isUiV2() ? 4 : 3, h: 6 };
    },
    initial: { w: 3, h: 3 },
    available: domain(Domain.BOOKS),
  },
  musicToListen: {
    type: "musicToListen",
    icon: "music",
    title: () =>
      isUiV2()
        ? m.home_title_music()
        : `${m.common_Music()} · ${m.home_music_listening()}`,
    description: () => m.home_widget_music_description(),
    min: { w: 3, h: 3 },
    max: { w: 12, h: 8 },
    initial: { w: 3, h: 5 },
    configurable: true,
    sorts: ["recent", "title"],
    available: domain(Domain.MUSIC),
  },
  podcastsToListen: {
    type: "podcastsToListen",
    icon: "podcast",
    title: () =>
      isUiV2()
        ? m.home_title_podcasts()
        : `${m.common_Podcasts()} · ${m.home_podcasts_to_listen()}`,
    description: () => m.home_widget_podcasts_description(),
    min: { w: 3, h: 3 },
    max: { w: 12, h: 8 },
    initial: { w: 3, h: 5 },
    configurable: true,
    sorts: ["recent", "title"],
    available: domain(Domain.PODCASTS),
  },
  activity: {
    type: "activity",
    icon: "activity",
    title: () => m.home_activity_title(),
    description: () => m.home_widget_activity_description(),
    min: { w: 4, h: 4 },
    max: { w: 12, h: 12 },
    initial: { w: 9, h: 6 },
    configurable: true,
    available: (gate) => gate.socialEnabled,
  },
  quickLinks: {
    type: "quickLinks",
    icon: "link",
    title: () => m.home_widget_quick_links_title(),
    description: () => m.home_widget_quick_links_description(),
    min: { w: 3, h: 2 },
    max: { w: 12, h: 12 },
    initial: { w: 3, h: 6 },
    repeatable: true,
    configurable: true,
    available: always,
  },
  myLists: {
    type: "myLists",
    icon: "list",
    title: () => m.lists_title(),
    description: () => m.home_widget_my_lists_description(),
    min: { w: 3, h: 4 },
    max: { w: 12, h: 8 },
    initial: { w: 6, h: 5 },
    configurable: true,
    sorts: ["recent", "created", "size", "title"],
    available: always,
  },
  listContent: {
    type: "listContent",
    icon: "list",
    title: () => m.home_widget_list_content_title(),
    description: () => m.home_widget_list_content_description(),
    min: { w: 3, h: 4 },
    max: { w: 12, h: 8 },
    initial: { w: 6, h: 5 },
    repeatable: true,
    configurable: true,
    available: always,
  },
  savedView: {
    type: "savedView",
    icon: "library",
    title: () => m.home_widget_saved_view_title(),
    description: () => m.home_widget_saved_view_description(),
    min: { w: 3, h: 4 },
    max: { w: 12, h: 8 },
    initial: { w: 6, h: 5 },
    repeatable: true,
    configurable: true,
    available: always,
  },
  note: {
    type: "note",
    icon: "edit",
    title: () => m.home_widget_note_title(),
    description: () => m.home_widget_note_description(),
    min: { w: 2, h: 2 },
    max: { w: 12, h: 10 },
    initial: { w: 3, h: 4 },
    repeatable: true,
    configurable: true,
    available: always,
  },
  friendsPodium: {
    type: "friendsPodium",
    icon: "crown",
    title: () => m.gamification_widget_friends_podium_title(),
    description: () => m.gamification_widget_friends_podium_description(),
    min: { w: 3, h: 4 },
    max: { w: 6, h: 6 },
    initial: { w: 3, h: 5 },
    configurable: true,
    available: (gate) => gate.socialEnabled && gate.gamificationEnabled,
  },
  levelStreak: {
    type: "levelStreak",
    icon: "flame",
    title: () => m.gamification_widget_level_streak_title(),
    description: () => m.gamification_widget_level_streak_description(),
    min: { w: 3, h: 3 },
    // The V2 has a row more to spell the streak out under the week.
    get max() {
      return { w: 4, h: isUiV2() ? 4 : 3 };
    },
    initial: { w: 3, h: 3 },
    available: (gate) => gate.gamificationEnabled,
  },
  favorites: {
    type: "favorites",
    icon: "star",
    title: () => m.common_favorites(),
    description: () => m.home_widget_favorites_description(),
    min: { w: 3, h: 4 },
    max: { w: 12, h: 8 },
    initial: { w: 6, h: 5 },
    configurable: true,
    available: always,
  },
  tonightPick: {
    type: "tonightPick",
    icon: "sparkles",
    title: () => m.home_widget_tonight_pick_title(),
    description: () => m.home_widget_tonight_pick_description(),
    min: { w: 3, h: 4 },
    max: { w: 6, h: 8 },
    initial: { w: 3, h: 6 },
    configurable: true,
    available: domain(Domain.MEDIA),
  },
  onThisDay: {
    type: "onThisDay",
    icon: "hourglass",
    title: () => m.home_widget_on_this_day_title(),
    description: () => m.home_widget_on_this_day_description(),
    min: { w: 3, h: 4 },
    max: { w: 12, h: 8 },
    initial: { w: 6, h: 5 },
    available: always,
  },
  myYear: {
    type: "myYear",
    icon: "calendar",
    title: () => m.home_widget_my_year_title(),
    description: () => m.home_widget_my_year_description(),
    min: { w: 3, h: 3 },
    max: { w: 6, h: 6 },
    initial: { w: 3, h: 4 },
    available: always,
  },
  quickSearch: {
    type: "quickSearch",
    icon: "search",
    title: () => m.home_widget_quick_search_title(),
    description: () => m.home_widget_quick_search_description(),
    min: { w: 3, h: 1 },
    max: { w: 12, h: 1 },
    initial: { w: 6, h: 1 },
    available: always,
  },
  // A hairline to set groups of widgets apart, one cell thick.
  dividerHorizontal: {
    type: "dividerHorizontal",
    icon: "divider-horizontal",
    title: () => m.home_widget_divider_horizontal_title(),
    description: () => m.home_widget_divider_horizontal_description(),
    min: { w: 2, h: 1 },
    max: { w: 12, h: 1 },
    initial: { w: 12, h: 1 },
    repeatable: true,
    // Its title, which only the V2 shows.
    get configurable() {
      return isUiV2();
    },
    available: always,
  },
  dividerVertical: {
    type: "dividerVertical",
    icon: "divider-vertical",
    title: () => m.home_widget_divider_vertical_title(),
    description: () => m.home_widget_divider_vertical_description(),
    min: { w: 1, h: 2 },
    max: { w: 1, h: 24 },
    initial: { w: 1, h: 6 },
    repeatable: true,
    available: always,
  },
};

/** The catalog's sections, in the order the "Ajouter un widget" dialog shows them. */
export const HOME_WIDGET_GROUPS: {
  id: string;
  title: () => string;
  description: () => string;
  types: HomeWidgetType[];
}[] = [
  {
    id: "resume",
    title: () => m.home_catalog_group_resume_title(),
    description: () => m.home_catalog_group_resume_description(),
    types: [
      "toWatch",
      "resume",
      "gamesPlaying",
      "booksReading",
      "musicToListen",
      "podcastsToListen",
      "tonightPick",
    ],
  },
  {
    id: "follow",
    title: () => m.home_catalog_group_follow_title(),
    description: () => m.home_catalog_group_follow_description(),
    types: [
      "thisWeek",
      "readingGoal",
      "levelStreak",
      "friendsPodium",
      "activity",
      "onThisDay",
      "myYear",
    ],
  },
  {
    id: "collections",
    title: () => m.home_catalog_group_collections_title(),
    description: () => m.home_catalog_group_collections_description(),
    types: ["favorites", "myLists", "listContent", "savedView"],
  },
  {
    id: "layout",
    title: () => m.home_catalog_group_layout_title(),
    description: () => m.home_catalog_group_layout_description(),
    types: [
      "quickLinks",
      "note",
      "dividerHorizontal",
      "dividerVertical",
      "quickSearch",
    ],
  },
];

/** A divider only arranges the others: a page of dividers alone is empty. */
export const isDivider = (type: HomeWidgetType): boolean =>
  type === "dividerHorizontal" || type === "dividerVertical";

/** Drawn edge to edge, without a title or the padding of a block. */
export const isUntitled = (type: HomeWidgetType): boolean =>
  type === "quickSearch" || isDivider(type);

const FILLED: ReadonlySet<HomeWidgetType> = new Set([
  "thisWeek",
  "readingGoal",
  "levelStreak",
  "friendsPodium",
  "activity",
  "onThisDay",
  "myYear",
]);

/**
 * In the V2, covers sit straight on the page; what is only read (days, figures,
 * names) gets a ground.
 */
export const isFilled = (type: HomeWidgetType): boolean =>
  isUiV2() && FILLED.has(type);

/** A filled widget, or one that draws a ground of its own: a sheet, a poster. */
export const hasGround = (type: HomeWidgetType, size: BoxSize): boolean =>
  isFilled(type) ||
  (isUiV2() &&
    (type === "note" ||
      (type === "tonightPick" && tonightLook(size) !== "facts")));

/** Whether a stored widget is shown: a known, shipped kind the gate allows. */
export function isWidgetShown(type: string, gate: HomeGate): boolean {
  const def = HOME_WIDGETS[type as HomeWidgetType];
  return !!def && !def.comingSoon && def.available(gate);
}
