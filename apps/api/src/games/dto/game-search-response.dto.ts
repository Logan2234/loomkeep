import { GameSummaryResponseDto } from "./game-summary-response.dto";

export class GameSearchResponseDto {
  results!: GameSummaryResponseDto[];
}
