import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";

/** An account in someone's followers/following, seen from the viewer. */
export class ConnectionResponseDto extends UserSummaryResponseDto {
  /** The viewer follows this account. */
  following!: boolean;

  /** The viewer asked to follow this (PRIVATE) account; not accepted yet. */
  requested!: boolean;

  /** A friend of the viewer — the same rule as `RelationshipDto.isFriend`. */
  isFriend!: boolean;
}
