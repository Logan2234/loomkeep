import { IsDateString, IsOptional } from "class-validator";

export class AddAlbumRelistenDto {
  /** Defaults to now. */
  @IsOptional()
  @IsDateString()
  finishedAt?: string;
}
