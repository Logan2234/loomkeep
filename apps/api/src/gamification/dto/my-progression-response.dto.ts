/**
 * The viewer's own progression total. `xp` is null when GAMIFICATION_ENABLED
 * is off. Served by the gamification module rather than the social profile,
 * so a SOCIAL_ENABLED=false instance still has levels ("solo first").
 */
export class MyProgressionResponseDto {
  xp!: number | null;
}
