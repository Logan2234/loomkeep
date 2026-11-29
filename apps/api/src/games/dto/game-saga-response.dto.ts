import type { LibrarySagaDto } from "@loomkeep/shared/contracts";
import type { GameStatus, ReleaseDatePrecision } from "@loomkeep/shared/enums";
import { GameSummaryResponseDto } from "./game-summary-response.dto";

/** One main game of an IGDB series, in release order. */
export class GameSagaMemberResponseDto extends GameSummaryResponseDto {
  /** The first day of its release period; null when undated. */
  releaseDate!: string | null;
  releaseDatePrecision!: ReleaseDatePrecision | null;

  /** Announced but not out yet: shown, never counted in the progress. */
  upcoming!: boolean;

  /** The player's library status, null when not tracked. */
  status!: GameStatus | null;
}

/** An IGDB series, kept to its main games (no spin-off, DLC or remaster). */
export class GameSagaResponseDto {
  /** Stable id of the saga, e.g. `IGDB:18`. */
  key!: string;
  title!: string;
  members!: GameSagaMemberResponseDto[];
}

/** `GET /games/:source/:sourceId/saga`. */
export class GameSagaLookupResponseDto {
  /** Null when the game is a main game of no series of two or more. */
  saga!: GameSagaResponseDto | null;
}

export class LibraryGameSagaResponseDto implements LibrarySagaDto<GameSagaMemberResponseDto> {
  key!: string;
  title!: string;
  members!: GameSagaMemberResponseDto[];
  next!: GameSagaMemberResponseDto | null;
  seen!: number;
  released!: number;
  lastActivityAt!: string;
  finishedAt!: string | null;
}

export class LibraryGameSagasResponseDto {
  inProgress!: LibraryGameSagaResponseDto[];
  waiting!: LibraryGameSagaResponseDto[];
  finished!: LibraryGameSagaResponseDto[];
}
