import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";

/** A pending incoming follow request the user can approve/reject. */
export class FollowRequestResponseDto {
  /** The Follow row id. */
  id!: string;
  user!: UserSummaryResponseDto;
  createdAt!: string;
}
