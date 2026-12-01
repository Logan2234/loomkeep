import { UserSummaryResponseDto } from "../../common/dto/user-summary-response.dto";

/** Where someone stands with a work, in its domain's own terms. */
export class WorkProgressResponseDto {
  /** The domain's status value (EntryStatus, GameStatus, BookStatus…). */
  status!: string;

  /** A series: the furthest episode seen, specials aside. */
  season!: number | null;
  episode!: number | null;

  /** A book: the page reached, out of `pageCount` when known. */
  page!: number | null;
  pageCount!: number | null;

  /** A game: time played. */
  playtimeMinutes!: number | null;

  /** Last time they moved on it. */
  updatedAt!: string;
}

/** A friend who tracks the work, as their library visibility allows. */
export class WorkFriendResponseDto extends WorkProgressResponseDto {
  user!: UserSummaryResponseDto;

  /** Their rating, only when they published a review the viewer may read. */
  rating!: number | null;
}

/** `GET /social/works/:type/:id/friends`. */
export class WorkFriendsResponseDto {
  /** Most recently active first. */
  friends!: WorkFriendResponseDto[];

  /** The viewer's own progress, to place them among their friends. */
  me!: WorkProgressResponseDto | null;

  /** A series: episodes per season, specials aside; empty otherwise. */
  seasons!: number[];
}
