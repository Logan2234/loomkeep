import { GameSource, GameStatus } from "@loomkeep/shared/enums";
import { IsIn, IsOptional, IsString } from "class-validator";
import { EntryBaseDto } from "../../work/dto/entry-base.dto";

/** Body for creating/updating a library entry from a catalogue game. */
export class UpsertGameEntryDto extends EntryBaseDto {
  @IsIn(Object.values(GameSource))
  source!: GameSource;

  @IsString()
  sourceId!: string;

  @IsOptional()
  @IsIn(Object.values(GameStatus))
  status?: GameStatus;
}
