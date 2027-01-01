import type { ReviewDto } from "#lib/api/generated/contracts.js";
import type { WorkTargetType } from "@loomkeep/shared/enums";

// Written reviews whose deletion waits for its undo toast. Shared, as the
// toast outlives the page: a save made meanwhile takes the deletion back,
// which would otherwise remove what was just saved.
const held = new Map<string, () => ReviewDto>();

const keyOf = (targetType: WorkTargetType, targetId: string) =>
  `${targetType}:${targetId}`;

/** `takeBack` cancels the deletion and returns the review as it was. */
export function holdDeletion(
  targetType: WorkTargetType,
  targetId: string,
  takeBack: () => ReviewDto,
): void {
  held.set(keyOf(targetType, targetId), takeBack);
}

export function releaseDeletion(
  targetType: WorkTargetType,
  targetId: string,
): void {
  held.delete(keyOf(targetType, targetId));
}

export function takeBackDeletion(
  targetType: WorkTargetType,
  targetId: string,
): ReviewDto | null {
  return held.get(keyOf(targetType, targetId))?.() ?? null;
}
