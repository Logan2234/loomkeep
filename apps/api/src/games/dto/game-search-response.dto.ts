import {
  GAME_SEARCH_VIA_KINDS,
  GAME_VERSION_KINDS,
  type GameSearchViaKind,
  type GameVersionKind,
} from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import { GameSummaryResponseDto } from "./game-summary-response.dto";

/** What matched the search on a game's behalf (CRE-10). */
export class GameSearchViaResponseDto {
  @ApiProperty({ enum: GAME_SEARCH_VIA_KINDS })
  kind!: GameSearchViaKind;

  /** The add-on, edition or port without the game's name, or the compilation's name. */
  title!: string;
}

/** A game a search found, itself or through what it stands for. */
export class GameSearchResultResponseDto extends GameSummaryResponseDto {
  /** Remake, remaster…: null for an original game. */
  @ApiProperty({ enum: GAME_VERSION_KINDS, nullable: true })
  kind!: GameVersionKind | null;

  /** Empty when the game matched by its own name. */
  via!: GameSearchViaResponseDto[];
}

export class GameSearchResponseDto {
  results!: GameSearchResultResponseDto[];
}
