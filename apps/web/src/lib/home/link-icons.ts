import type { IconName } from "#lib/types/icon-name.js";

/** The icons a link to a site can wear, besides any emoji. */
export const LINK_ICONS = [
  "globe",
  "link",
  "play",
  "tv",
  "clapperboard",
  "podcast",
  "music",
  "gamepad",
  "boardgame",
  "book",
  "manga",
  "library",
  "download",
  "database",
  "monitor",
  "smartphone",
  "calendar",
  "list",
  "message",
  "mail",
  "users",
  "rss",
  "ticket",
  "star",
  "heart",
  "flame",
  "camera",
  "gear",
  "home",
  "shield",
] as const satisfies readonly IconName[];

const ICONS = new Set<string>(LINK_ICONS);

// Flags, keycaps, skin tones and joined sequences are one grapheme each.
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The first emoji of what was typed or pasted, null without one. */
export function firstEmoji(text: string): string | null {
  for (const { segment } of graphemes.segment(text)) {
    if (
      /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment)
    )
      return segment;
  }

  return null;
}

/** How a stored link icon draws: one of the set, an emoji, or the globe. */
export function linkIcon(stored: string | undefined): {
  icon: IconName;
  emoji?: string;
} {
  if (stored && ICONS.has(stored)) return { icon: stored as IconName };
  const emoji = stored ? firstEmoji(stored) : null;
  return emoji ? { icon: "globe", emoji } : { icon: "globe" };
}
