import { STORAGE_KEYS } from "#lib/constants/storage-keys.js";
import type {
  CreatorSearchKind,
  CreatorSource,
} from "@loomkeep/shared/contracts";

const MAX = 6;

/** A creator opened from the search, kept to reopen in one tap. */
export interface RecentCreator {
  href: string;
  name: string;
  kind: CreatorSearchKind;
  imageUrl: string | null;
  source: CreatorSource;
}

/** A term searched, or a creator opened. */
export type RecentSearch = string | RecentCreator;

/** What tells two recent searches apart. */
export const recentKey = (item: RecentSearch) =>
  typeof item === "string" ? item.toLowerCase() : item.href;

function isRecent(value: unknown): value is RecentSearch {
  if (typeof value === "string") return true;
  const creator = value as Partial<RecentCreator> | null;
  return (
    typeof creator?.href === "string" &&
    creator.href.startsWith("/app/") &&
    typeof creator.name === "string"
  );
}

export function readRecentSearches(): RecentSearch[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.recentSearches) ?? "[]",
    );
    return Array.isArray(stored) ? stored.filter(isRecent).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

function save(items: RecentSearch[]): RecentSearch[] {
  try {
    localStorage.setItem(STORAGE_KEYS.recentSearches, JSON.stringify(items));
  } catch {
    // Only a convenience: the list just doesn't outlive this page.
  }

  return items;
}

/** Newest first, one searched or opened again moving back to the top. */
function remember(item: RecentSearch): RecentSearch[] {
  const others = readRecentSearches().filter(
    (other) => recentKey(other) !== recentKey(item),
  );
  return save([item, ...others].slice(0, MAX));
}

export function rememberSearch(term: string): RecentSearch[] {
  const trimmed = term.trim();
  return trimmed ? remember(trimmed) : readRecentSearches();
}

export function rememberCreator(creator: RecentCreator): RecentSearch[] {
  return remember(creator);
}

export function forgetSearch(item: RecentSearch): RecentSearch[] {
  return save(
    readRecentSearches().filter(
      (other) => recentKey(other) !== recentKey(item),
    ),
  );
}
