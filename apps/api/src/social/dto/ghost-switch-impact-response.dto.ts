/** Live counts of what a switch to Figurant mode would immediately affect. */
export class GhostSwitchImpactResponseDto {
  followersToRemove!: number;
  outgoingFollowsToCancel!: number;
  listsToDowngrade!: number;
}
