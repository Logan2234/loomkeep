import type { EpisodeWatchBatchAction } from "@loomkeep/shared/contracts";
import { Type } from "class-transformer";
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";

export class EpisodeWatchesBatchDto {
  @IsIn(["watch", "rewatch", "unwatch"])
  action!: EpisodeWatchBatchAction;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  episodeIds!: string[];
}

export class EpisodeWatchRestoreBodyDto {
  @IsString()
  episodeId!: string;

  /** Null for a viewing with no known date, as imports leave them. */
  @IsOptional()
  @IsDateString()
  watchedAt!: string | null;
}

export class UndoEpisodeWatchesDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  deleteWatchIds?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EpisodeWatchRestoreBodyDto)
  restore?: EpisodeWatchRestoreBodyDto[];
}

export class CreatedEpisodeWatchResponseDto {
  id!: string;
  episodeId!: string;
}

/** What a bulk watch action changed: exactly what undoing it needs. */
export class EpisodeWatchBatchResponseDto {
  created!: CreatedEpisodeWatchResponseDto[];
  removed!: EpisodeWatchRestoreBodyDto[];
}

/** What unwatching took away, to bring back with its dates on "Undo". */
export class RemovedEpisodeWatchesResponseDto {
  removed!: EpisodeWatchRestoreBodyDto[];
}
