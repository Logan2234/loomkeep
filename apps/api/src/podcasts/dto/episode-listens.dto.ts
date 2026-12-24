import type { EpisodeListenBatchAction } from "@loomkeep/shared/contracts";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";

/** Most episodes one action can touch. */
const EPISODE_LISTEN_BATCH_MAX = 500;

/** Most listens one undo can touch: "up to here" can cover a whole show. */
const EPISODE_LISTEN_UNDO_MAX = 5000;

export class EpisodeListensBatchDto {
  @IsIn(["listen", "relisten", "unlisten"])
  action!: EpisodeListenBatchAction;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(EPISODE_LISTEN_BATCH_MAX)
  @IsString({ each: true })
  episodeIds!: string[];
}

export class EpisodeListenRestoreBodyDto {
  @IsString()
  episodeId!: string;

  /** Null for a listen with no known date. */
  @IsOptional()
  @IsDateString()
  listenedAt!: string | null;
}

export class UndoEpisodeListensDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(EPISODE_LISTEN_UNDO_MAX)
  @IsString({ each: true })
  deleteListenIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(EPISODE_LISTEN_UNDO_MAX)
  @ValidateNested({ each: true })
  @Type(() => EpisodeListenRestoreBodyDto)
  restore?: EpisodeListenRestoreBodyDto[];
}

/** What a listen action changed: exactly what undoing it needs. */
export class EpisodeListensResponseDto {
  /** Listens it created. */
  createdIds!: string[];

  /** Listens it removed. */
  removed!: EpisodeListenRestoreBodyDto[];

  /** The show was only "to listen": this put it in "listening". */
  started!: boolean;
}
