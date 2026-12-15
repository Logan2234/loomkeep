import { LabelCountResponseDto } from "../../common/dto/label-count-response.dto";
import { MonthCountResponseDto } from "./social-stats-response.dto";

export class MusicStatsResponseDto {
  /**
   * Each LISTENED album's `runtimeMin` once per listen: its first listen and
   * every relisten.
   */
  listenDurationMin!: number;

  /**
   * Dated listens (first listens and relistens) per UTC month, ascending,
   * only months with one. An undated listen (starter deck, import) has none.
   */
  listensByMonth!: MonthCountResponseDto[];

  /** Sum of `trackCount` across the whole library, any status. */
  totalTracks!: number;

  /** Across the whole library, any status. */
  distinctArtistsCount!: number;

  /** By listens of their LISTENED albums, full ranked list — the front caps the display. */
  topArtists!: LabelCountResponseDto[];

  /** Album/EP/Single/Compilation…, full ranked list. */
  releaseTypeSplit!: LabelCountResponseDto[];

  /** Albums by relisten count, those relistened at least once. */
  mostRelistened!: LabelCountResponseDto[];

  /** Relistens among all listens, 0 to 1; 0 with no listen. */
  relistenShare!: number;
}
