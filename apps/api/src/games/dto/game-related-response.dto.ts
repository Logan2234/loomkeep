import {
  GAME_ADDON_KINDS,
  GAME_VERSION_KINDS,
  type GameAddonKind,
  type GameVersionKind,
} from "@loomkeep/shared/contracts";
import { ApiProperty } from "@nestjs/swagger";
import { GameSummaryResponseDto } from "./game-summary-response.dto";

/** An expansion, DLC or pack of a game, listed on its page only (CRE-10). */
export class GameAddonResponseDto {
  /** The add-on's IGDB id. */
  sourceId!: string;

  /** Its name without the game's own ("Blood and Wine"). */
  title!: string;

  @ApiProperty({ enum: GAME_ADDON_KINDS })
  kind!: GameAddonKind;

  /** Release year, when known. */
  year!: number | null;
  coverUrl!: string | null;

  /** Not out yet: nothing to own. */
  upcoming!: boolean;
}

/** Another game tied to this one: its original, a remake, a remaster… */
export class GameVersionResponseDto extends GameSummaryResponseDto {
  @ApiProperty({ enum: GAME_VERSION_KINDS })
  kind!: GameVersionKind;
}

/** An add-on the player owns, and whether they finished it. */
export class GameEntryAddonResponseDto {
  /** The add-on's IGDB id. */
  sourceId!: string;
  finished!: boolean;
}
