import type { Emote } from "@loomkeep/shared/enums";
import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";

/** One member's reaction to an activity. */
export class ActivityReactorResponseDto {
  user!: UserSummaryResponseDto;
  emote!: Emote;
}
