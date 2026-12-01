import { IsString, MinLength } from "class-validator";

/** Replaces the entire instance database with a previously downloaded dump. */
export class RestoreBackupDto {
  @IsString()
  @MinLength(1)
  sql!: string;
}
