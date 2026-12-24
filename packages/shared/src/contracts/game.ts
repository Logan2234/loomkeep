import type { GameStatus } from "../enums";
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

/**
 * Content of a game, shown on its page and never tracked alone (CRE-10).
 * A pack (skins, items) can be owned but not finished.
 */
export const GAME_ADDON_KINDS = ["EXPANSION", "DLC", "PACK"] as const;
export type GameAddonKind = (typeof GAME_ADDON_KINDS)[number];

/** A separate game tied to this one: its original, or a remake of it… */
export const GAME_VERSION_KINDS = [
  "ORIGINAL",
  "REMAKE",
  "REMASTER",
  "EXPANDED",
  "STANDALONE_EXPANSION",
  "FORK",
] as const;
export type GameVersionKind = (typeof GAME_VERSION_KINDS)[number];

/**
 * Why a search shows a game it wasn't asked by name: one of its add-ons,
 * editions or ports matched, or a compilation that contains it.
 */
export const GAME_SEARCH_VIA_KINDS = [
  "ADDON",
  "EDITION",
  "PORT",
  "COMPILATION",
] as const;
export type GameSearchViaKind = (typeof GAME_SEARCH_VIA_KINDS)[number];

export const GAME_SORT_KEYS = [
  "added",
  "title",
  "rating",
  "playtime",
  "finished",
  "started",
  "released",
  "status",
] as const;
export type GameSortKey = (typeof GAME_SORT_KEYS)[number];

export type GameFilterStatus = GameStatus | typeof SESSION_FILTER_PAUSED;
