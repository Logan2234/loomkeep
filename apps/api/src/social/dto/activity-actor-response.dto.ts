/** Minimal identity of the person an activity event belongs to. */
export class ActivityActorResponseDto {
  username!: string;
  displayName!: string;
  avatarUrl!: string | null;
}
