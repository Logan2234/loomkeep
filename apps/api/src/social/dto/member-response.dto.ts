import { ConnectionResponseDto } from "./connection-response.dto";

/** A member found by the member search or suggested to the viewer. */
export class MemberResponseDto extends ConnectionResponseDto {
  /** This account follows the viewer (accepted). */
  followsYou!: boolean;

  /** When this account started following the viewer, if it does. */
  followedYouAt!: string | null;

  /**
   * Friends of the viewer who count this account as a friend too. The
   * viewer can always see who they are: each is the viewer's friend, whose
   * follow lists a friend may open.
   */
  mutualCount!: number;

  /** Display names of the first mutual friends, alphabetically (two at most). */
  mutualNames!: string[];
}
