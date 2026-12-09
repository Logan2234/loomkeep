import { IsBoolean, IsString, MaxLength, MinLength } from "class-validator";

/** Marks an add-on of the entry's game as owned, finished or not. */
export class SetGameEntryAddonDto {
  /** The add-on's name as the game page shows it, kept for the account export. */
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  /** Never true for a pack: the page offers it on expansions and DLCs only. */
  @IsBoolean()
  finished!: boolean;
}
