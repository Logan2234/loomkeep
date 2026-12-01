import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";

/** A user granted edit access to someone else's list. */
export class ListMemberResponseDto {
  user!: UserSummaryResponseDto;
  createdAt!: string;
}
