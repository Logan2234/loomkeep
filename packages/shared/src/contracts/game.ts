import type { GameSource, GameStatus } from "../enums";
import type { SESSION_FILTER_PAUSED } from "./session";

/** IGDB platform names run to "Super Nintendo Entertainment System" and beyond. */
export const GAME_PLATFORM_MAX_LENGTH = 100;

/** Stores a game page links to, in display order: PC, then mobile. */
export const GAME_STORES = [
  "STEAM",
  "GOG",
  "EPIC",
  "ITCH",
  "PLAYSTATION",
  "XBOX",
  "NINTENDO",
  "APP_STORE",
  "GOOGLE_PLAY",
] as const;
export type GameStore = (typeof GAME_STORES)[number];

/** A persisted game referenced by at least one user (on-demand cache). */
export interface GameItemDto {
  id: string;
  title: string;
  coverUrl: string | null;
  canonicalSource: GameSource;
  /** External ID in `canonicalSource`, used to address the game detail page. */
  sourceId: string;
  /** Not out yet; absent once released. */
  upcoming?: boolean;
}

export const GAME_SORT_KEYS = [
  "added",
  "title",
  "rating",
  "playtime",
  "finished",
  "started",
  "status",
] as const;
export type GameSortKey = (typeof GAME_SORT_KEYS)[number];

export type GameFilterStatus = GameStatus | typeof SESSION_FILTER_PAUSED;
