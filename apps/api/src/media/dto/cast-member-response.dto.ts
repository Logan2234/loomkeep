export class CastMemberResponseDto {
  /**
   * Source id of the cast entity (TMDB person id), used to open its detail.
   * null when the source exposes no linkable entity (e.g. AniList characters),
   * in which case the member is not clickable.
   */
  id!: string | null;
  name!: string;

  /** Character/role, when known. */
  role!: string | null;
  photoUrl!: string | null;

  /**
   * The character's own photo, when `photoUrl`/`name` refer to the voice
   * actor instead (AniList) — lets the cast card show both side by side.
   * Null when there's no separate character image (TMDB, or an AniList
   * entry with no voice actor credited, where `photoUrl` already is the
   * character's).
   */
  characterPhotoUrl!: string | null;
}
