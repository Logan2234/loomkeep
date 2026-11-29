import { FiguresResponseDto, MyYearResponseDto } from "./my-year-response.dto";

/**
 * A profile's « En chiffres » (PRV-05): the year as « Mon année » counts it,
 * and the same counters over the whole library. Each follows its domain's
 * library visibility for the viewer.
 */
export class ProfileFiguresResponseDto {
  thisYear!: MyYearResponseDto;
  allTime!: FiguresResponseDto;
}
