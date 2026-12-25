import { presentParts } from "#lib/ui/format.js";

/** A V1 card's line, each part kept on the same line as its separator. */
export function cardLine(...parts: (string | number | null | undefined)[]) {
  return presentParts(...parts).join("\u00a0· ");
}
