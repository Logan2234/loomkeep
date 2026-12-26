import type {
  GameOwnershipStatus,
  GameStatus,
  TrackingCycleStatus,
} from "@loomkeep/shared/enums";
import { GameItemResponseDto } from "./game-item-response.dto";

export class GamePlaythroughResponseDto {
  id!: string;
  number!: number;
  status!: TrackingCycleStatus;
  startedAt!: string | null;
  finishedAt!: string | null;
  sessionCount!: number;
  trackedMinutes!: number;

  /** True when migrated history only supplied a completion date. */
  legacyIncomplete!: boolean;
}

export class GameEntryResponseDto {
  id!: string;
  game!: GameItemResponseDto;
  status!: GameStatus;

  /** 0–10, half-points allowed. */
  rating!: number | null;
  notes!: string | null;
  favorite!: boolean;

  /** Total time played, in minutes (imported from Steam or set manually). */
  playtimeMinutes!: number;

  /** A normal playthrough's usual length, in minutes; null when unknown. */
  usualPlaytimeMinutes!: number | null;

  /** Sum of dated sessions recorded in Loomkeep. */
  trackedPlaytimeMinutes!: number;

  /** Latest total reported by Steam, kept separate from Loomkeep sessions. */
  steamPlaytimeMinutes!: number | null;
  steamSyncedAt!: string | null;

  /** Latest dated Loomkeep session, used for the derived paused signal. */
  lastSessionAt!: string | null;
  startedAt!: string | null;
  finishedAt!: string | null;

  /** When the entry was added to the library (ISO). */
  createdAt!: string;

  /** Playthrough history, current one first. */
  playthroughs!: GamePlaythroughResponseDto[];

  /** How the user holds this game, if set (NONE = unset). */
  ownershipStatus!: GameOwnershipStatus;

  /** Free-form detail for DIGITAL/SUBSCRIPTION (e.g. "Steam"); null otherwise. */
  ownershipSource!: string | null;

  /** A PHYSICAL copy currently lent to someone. */
  lentOut!: boolean;

  /** A loan runs: a PHYSICAL copy lent out, or a BORROWED one given a person or a date. */
  loanActive!: boolean;

  /** Who it was borrowed from (BORROWED) or lent to (lentOut); a private note. */
  loanPerson!: string | null;

  /** Since when the loan runs (YYYY-MM-DD). */
  loanSince!: string | null;

  /** The platform it's played on, one of `game.platforms`; null when unset. */
  platform!: string | null;

  /** The user asked to be told when the game comes out. */
  releaseAlertsEnabled!: boolean;
}
