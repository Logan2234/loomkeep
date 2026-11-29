import { EpisodeWithWatchesResponseDto } from "./episode-with-watches-response.dto";

export class SeasonWithWatchesResponseDto {
  id!: string;
  number!: number;
  title!: string | null;
  episodes!: EpisodeWithWatchesResponseDto[];
}
