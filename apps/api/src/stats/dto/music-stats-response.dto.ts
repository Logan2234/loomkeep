import { LabelCountResponseDto } from "../../common/dto/label-count-response.dto";

export class MusicStatsResponseDto {
  /** Sum of `runtimeMin` across LISTENED albums with a known duration. */
  listenDurationMin!: number;

  /** Sum of `trackCount` across the whole library, any status. */
  totalTracks!: number;

  /** Across the whole library, any status. */
  distinctArtistsCount!: number;

  /** By album count, full ranked list — the front caps the display. */
  topArtists!: LabelCountResponseDto[];

  /** Album/EP/Single/Compilation…, full ranked list. */
  releaseTypeSplit!: LabelCountResponseDto[];
}
