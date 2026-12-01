import type { ImportCommitOverride } from "@loomkeep/shared/contracts";
import {
  IsArray,
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
} from "class-validator";

/** Body of `POST /import/:source/:jobId/commit` — the user's decisions. */
export class CommitImportDto {
  /** Plan keys the user chose to import. */
  @IsArray()
  @IsString({ each: true })
  include!: string[];

  // Free-form map (key → chosen status); its inner shape is read defensively.
  @IsOptional()
  @IsObject()
  statuses?: Record<string, string>;

  // Free-form map (key → chosen match); its inner shape is read defensively.
  @IsOptional()
  @IsObject()
  overrides?: Record<string, ImportCommitOverride>;

  /** Wipe the domain's library before writing (destructive replace). */
  @IsOptional()
  @IsBoolean()
  overwrite?: boolean;
}
