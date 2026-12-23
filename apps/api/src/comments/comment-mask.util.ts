import { type WorkTargetType } from "@loomkeep/shared/enums";

/**
 * Whether a comment should render blurred right now: purely the author's
 * own spoiler tag (V2: no auto progression-based gate — the viewer is
 * trusted to have tagged it correctly). MUSIC is never masked (no
 * narrative to spoil), even if a row somehow carries the tag.
 */
export function isMasked(
  targetType: WorkTargetType,
  spoilerTag: boolean,
): boolean {
  return targetType !== "MUSIC" && spoilerTag;
}
