export class CastMemberResponseDto {
  /** TMDB person id, used to open their page; null when not linkable. */
  id!: string | null;
  name!: string;

  /** Character/role, when known. */
  role!: string | null;
  photoUrl!: string | null;
}
