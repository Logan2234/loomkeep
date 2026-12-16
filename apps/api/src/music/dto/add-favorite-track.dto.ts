import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class AddFavoriteTrackDto {
  /** The track's title as listed, kept for the data export. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title!: string;
}
