/** One work saved in an account's library, as the admin sees it. */
export class AdminUserLibraryEntryResponseDto {
  id!: string;
  title!: string;
  imageUrl!: string | null;

  /** Client route to the work's page, null when the catalog id is unknown. */
  href!: string | null;

  /** The entry's status in its own domain (EntryStatus, GameStatus, BookStatus, MusicStatus or PodcastStatus). */
  status!: string;
  favorite!: boolean;

  /** When the account added the work to its library. */
  addedAt!: string;
}
