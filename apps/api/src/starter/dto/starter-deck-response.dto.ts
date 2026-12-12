import { StarterCardResponseDto } from "./starter-card-response.dto";

/** A lot of the starter deck: the next works the user hasn't answered. */
export class StarterDeckResponseDto {
  cards!: StarterCardResponseDto[];
}
