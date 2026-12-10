import { Domain, ProfileAccess } from "@loomkeep/shared/enums";
import { ApiProperty } from "@nestjs/swagger";

const PROFILE_REACH = ["FULL", "IDENTITY", "NONE"] as const;

/** How much of the profile an audience reaches. */
export type ProfileReach = (typeof PROFILE_REACH)[number];

/** What another member sees of the profile, as a non-friend and as a friend. */
export class ProfileReachDto {
  /** FULL: bio, counts and content; IDENTITY: name and photo only. */
  @ApiProperty({ enum: PROFILE_REACH })
  members!: ProfileReach;

  @ApiProperty({ enum: PROFILE_REACH })
  friends!: ProfileReach;
}

/** One domain's facet: who reaches it. */
export class DomainReachDto {
  @ApiProperty({ enum: Domain })
  domain!: Domain;

  /** Library entries, or activity events, in this domain. */
  count!: number;

  /** Members who aren't friends see it. */
  members!: boolean;

  friends!: boolean;
}

/** Content items carrying their own audience: how many each one reaches. */
export class ItemReachDto {
  total!: number;
  members!: number;
  friends!: number;
}

export class SharedDataDto {
  profile!: ProfileReachDto;
  library!: DomainReachDto[];
  activity!: DomainReachDto[];
  reviews!: ItemReachDto;
  /** Lists the account owns. */
  lists!: ItemReachDto;
  /** Every member can read them. */
  comments!: number;
  /** Accepted follows, both ways. */
  connections!: number;
  /** Whether non-friends and friends can open the follower lists. */
  connectionsMembers!: boolean;
  connectionsFriends!: boolean;
  /** Sent messages: only the other member of each conversation reads them. */
  messages!: number;
  /** A Figurant's reviews and comments show under a pseudonym. */
  pseudonymous!: boolean;
}

/** What no other member ever sees, whatever the privacy settings. */
export class PrivateDataDto {
  /** Game and reading sessions, and running timers. */
  sessions!: number;
  /** Entries with a private note. */
  notes!: number;
  /** Entries with an ownership status (loans go with it). */
  ownership!: number;
  /** Reading goals and saved library views. */
  goalsAndViews!: number;
  notifications!: number;
  /** Devices, API keys and passkeys. */
  security!: number;
}

/** What survives the account, and how. */
export class LeavingDataDto {
  /** Kept, detached from the account. */
  reviews!: number;
  comments!: number;
  /** Works the account added to other members' lists. */
  listItemsAdded!: number;
  /** Lists with editors: they go to their earliest editor. */
  transferredLists!: number;
}

/** "What Loomkeep knows about me": the account's data and who reaches it. */
export class AccountDataOverviewResponseDto {
  @ApiProperty({ enum: ProfileAccess })
  profileAccess!: ProfileAccess;

  /** Whether this instance deletes accounts left unused for 36 months. */
  inactiveAccountDeletion!: boolean;

  shared!: SharedDataDto;
  private!: PrivateDataDto;
  leaving!: LeavingDataDto;
}
