import { StarterCardResponseDto } from "./starter-card-response.dto";

/** A lot of the starter deck: the next works the user hasn't answered. */
export class StarterDeckResponseDto {
  cards!: StarterCardResponseDto[];
  /** Lots of this domain the user played to the end before this one. */
  lotsFinished!: number;
}
