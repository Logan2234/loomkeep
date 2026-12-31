import type {
  BulkEntriesResultDto,
  BulkEntriesTargetBody,
  BulkUpdateGameEntriesBody,
} from "#lib/api/generated/contracts.js";
import { STORAGE_KEYS } from "#lib/constants/storage-keys.js";
import { type SelectOption } from "#lib/types/select-option.js";

import { ownershipSourceLabel } from "#lib/constants/ownership-sources.js";
import { m } from "#lib/paraglide/messages.js";
import type {
  SavedViewDomain,
  SESSION_FILTER_PAUSED,
} from "@loomkeep/shared/contracts";
import type { WorkTargetType } from "@loomkeep/shared/enums";
import { joinMeta } from "../ui/format";
import { readStorage, removeStorage, writeStorage } from "../ui/local-storage";

export const LIBRARY_VIEW_MODES = [
  "cards",
  "table",
  "wall",
  "compact",
] as const;
export type LibraryViewMode = (typeof LIBRARY_VIEW_MODES)[number];

/** `wide`: below md the table renders as rows. */
export function viewModeLabel(mode: LibraryViewMode, wide: boolean): string {
  switch (mode) {
    case "cards":
      return m.library_view_cards();
    case "table":
      return wide ? m.library_view_table() : m.library_view_rows();
    case "wall":
      return m.library_view_wall();
    case "compact":
      return m.library_view_compact();
  }
}

// One key per library, and per device rather than per account: the table
// can suit the desktop while the cards stay on the phone.
const storageKey = STORAGE_KEYS.libraryView;

function isViewMode(value: string | null): value is LibraryViewMode {
  return LIBRARY_VIEW_MODES.some((mode) => mode === value);
}

export function readLibraryViewMode(domain: SavedViewDomain): LibraryViewMode {
  const stored = readStorage(storageKey(domain));
  return isViewMode(stored) ? stored : "cards";
}

export function writeLibraryViewMode(
  domain: SavedViewDomain,
  mode: LibraryViewMode,
): void {
  writeStorage(storageKey(domain), mode);
}

const columnsKey = STORAGE_KEYS.libraryColumns;

/** The table's visible column keys, or null when never customised (or unreadable). */
export function readLibraryColumns(domain: SavedViewDomain): string[] | null {
  try {
    const stored = JSON.parse(readStorage(columnsKey(domain)) ?? "null");
    return Array.isArray(stored) &&
      stored.every((key) => typeof key === "string")
      ? stored
      : null;
  } catch {
    return null;
  }
}

/** Null forgets the choice, back to the library's default columns. */
export function writeLibraryColumns(
  domain: SavedViewDomain,
  keys: string[] | null,
): void {
  if (keys) writeStorage(columnsKey(domain), JSON.stringify(keys));
  else removeStorage(columnsKey(domain));
}

// Poster size in cards mode: two or three columns on a phone, six or eight
// on a wide screen.
export type LibraryPosterSize = "large" | "small";

const posterSizeKey = STORAGE_KEYS.libraryPosterSize;

/** Phones default to small posters, three to a row; wider screens to large. */
export function readLibraryPosterSize(
  domain: SavedViewDomain,
  compact: boolean,
): LibraryPosterSize {
  const stored = readStorage(posterSizeKey(domain));
  if (stored === "large" || stored === "small") return stored;
  return compact ? "small" : "large";
}

export function writeLibraryPosterSize(
  domain: SavedViewDomain,
  size: LibraryPosterSize,
): void {
  writeStorage(posterSizeKey(domain), size);
}

/** What the table, compact and wall modes show of an entry, whatever its domain. */
export interface LibraryItemView {
  upcoming?: boolean;
  /** An unreleased game: its status and ownership wait for the release. */
  trackingLocked?: boolean;
  href: string;
  title: string;
  /** Type, authors or artists, shown under the title. */
  subtitle: string | null;
  imageUrl: string | null;
  /** An album cover: square rather than a poster's 2:3. */
  squareImage?: boolean;
  /** Over the poster's corner: an EP, a single… */
  badge?: string;
  /** Episodes waiting: a light count on the cover, and `byline` stands out. */
  waiting?: number;
  status: SelectOption & { cls: string };
  /**
   * What its status can be changed to, the one it has included: a series only
   * goes where its episodes let it. Every bulk status when left out.
   */
  statusChoices?: SelectOption[];
  /** The ownership status value ("NONE" when unset), for its inline menu. */
  ownership: string;
  ownershipSource: string | null;
  /** Where the entry's review lives: the rating is edited through it. */
  reviewTarget: { type: WorkTargetType; id: string };
  rating: number | null;
  favorite: boolean;
  /** Seen to the end that many times; shown from the second one. */
  timesSeen?: number;
  progress: {
    percent: number;
    label: string;
  } | null;
  /** How long it is, for a work not started: "2 h 49", "544 pages". */
  length: string | null;
  /** How far it got: "Page 212 of 544", and "212/544" after its status. */
  position: { text: string; short: string } | null;
  /** In progress with nothing new for a while, or for so long it's a ghost. */
  onHold: "paused" | "ghost" | null;
  /** Said under the title whatever the status: an album's artists. */
  byline?: string | null;
  finishedAt: string | null;
  releaseYear: number | null;
}

/** What a cover drawn alone is called: its title, then what its corner shows. */
export function coverLabel(item: LibraryItemView): string {
  return joinMeta(
    item.title,
    item.favorite ? m.common_favorite() : null,
    isRewatched(item) ? m.work_seen_times({ count: item.timesSeen }) : null,
  );
}

export function isRewatched(
  item: LibraryItemView,
): item is LibraryItemView & { timesSeen: number } {
  return (item.timesSeen ?? 0) > 1;
}

/**
 * A table column. `sort` is the library sort it drives from its header;
 * `defaultHidden` leaves it out until picked in the display menu.
 */
export type LibraryColumn<T> = {
  key: string;
  label: string;
  sort?: string;
  numeric?: boolean;
  defaultHidden?: boolean;
} & (
  | { kind: "title" | "status" | "progress" | "rating" }
  | {
      kind: "text";
      value: (entry: T) => string | null;
      /** Long free text (notes): cut to one line. */
      truncate?: boolean;
      /** Editable in place through the ownership menu. */
      ownership?: boolean;
    }
);

/** "Streaming · Netflix" for the ownership column, null when unset. */
export function ownershipText(
  options: SelectOption[],
  status: string,
  source: string | null,
): string | null {
  if (status === "NONE") return null;
  const label = options.find((o) => o.value === status)?.label ?? status;
  return joinMeta(label, source && ownershipSourceLabel(source));
}

/** Selection mode (UX-04), as each display mode renders it. */
export interface LibrarySelection<T> {
  active: boolean;
  has: (entry: T) => boolean;
  /** `range` (Shift) also selects everything since the last toggled entry. */
  toggle: (entry: T, range: boolean) => void;
  /** Every loaded entry is selected (the table header's checkbox). */
  allLoaded: boolean;
  someLoaded: boolean;
  toggleLoaded: () => void;
}

/**
 * A bulk edit on a library's entries, whatever its domain: each domain's
 * endpoint narrows `status` and `ownershipStatus` (BulkUpdateGameEntriesBody…).
 */
export type BulkUpdateEntries = Omit<
  BulkUpdateGameEntriesBody,
  "status" | "ownershipStatus"
> & { status?: string; ownershipStatus?: string };

type BulkUpdateOf<Status extends string, Ownership extends string> = Omit<
  BulkUpdateEntries,
  "status" | "ownershipStatus"
> & { status?: Status; ownershipStatus?: Ownership };

interface BulkStatusOption<T extends string = string> extends SelectOption<T> {
  /**
   * Said of an option only some works can take (see `statusChoices`): how many
   * of those picked, or null when they aren't all loaded.
   */
  hint?: (picked: { eligible: number; count: number } | null) => string;
}

/** A library's bulk actions, wired to its domain's endpoints. */
export interface LibraryBulkActions {
  statusOptions: BulkStatusOption[];
  /** Empty where a work can't be owned: a podcast. */
  ownershipOptions: SelectOption[];
  /** Presets offered in a submenu of their ownership status. */
  ownershipSources: Record<string, string[]>;
  update: (dto: BulkUpdateEntries) => Promise<BulkEntriesResultDto>;
  remove: (target: BulkEntriesTargetBody) => Promise<BulkEntriesResultDto>;
}

/**
 * A domain's bulk actions, its options held to what its endpoint takes: the
 * library's shared components only see strings.
 */
export function bulkActions<Status extends string, Ownership extends string>(
  actions: Omit<
    LibraryBulkActions,
    "statusOptions" | "ownershipOptions" | "update"
  > & {
    // The books' and games' pages also offer their "paused" filter here, which
    // the bulk endpoints refuse (BG-46 in docs/audit-refacto.md).
    statusOptions: BulkStatusOption<Status | typeof SESSION_FILTER_PAUSED>[];
    ownershipOptions: SelectOption<Ownership>[];
    update: (
      dto: BulkUpdateOf<Status, Ownership>,
    ) => Promise<BulkEntriesResultDto>;
  },
): LibraryBulkActions {
  return {
    ...actions,
    update: (dto) => actions.update(dto as BulkUpdateOf<Status, Ownership>),
  };
}

/** In-place editing of a table row (desktop only, outside selection mode). */
export interface LibraryInlineEdit<T> {
  statusOptions: SelectOption[];
  ownershipOptions: SelectOption[];
  ownershipSources: Record<string, string[]>;
  save: (
    entry: T,
    action: {
      status?: string;
      ownershipStatus?: string;
      ownershipSource?: string | null;
    },
  ) => void;
  /** The cell that just saved, to acknowledge it in place. */
  saved: { key: string; field: "status" | "ownership" } | null;
  /** Opens the entry's review, where its rating lives. */
  review: (entry: T) => void;
}

export const COMMON_LIBRARY_SORTS = {
  get added() {
    return m.library_sort_added();
  },
  get title() {
    return m.common_title();
  },
  get rating() {
    return m.library_rating();
  },
  get finished() {
    return m.library_sort_finished();
  },
  get started() {
    return m.library_sort_started();
  },
  get status() {
    return m.common_status();
  },
};
