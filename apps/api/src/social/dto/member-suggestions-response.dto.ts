import { MemberResponseDto } from "./member-response.dto";

/** The member search's empty state. */
export class MemberSuggestionsResponseDto {
  /** Friends of the viewer's friends, most mutual friends first. */
  friendsOfFriends!: MemberResponseDto[];

  /** Accounts that follow the viewer, not followed back, newest first. */
  followers!: MemberResponseDto[];
}
