import type { Emote } from "../enums";

/** Each emote's glyph, in the picker's order. */
export const EMOTE_GLYPHS: Record<Emote, string> = {
  LIKE: "👍",
  LOVE: "❤️",
  LAUGH: "😂",
  WOW: "😮",
  SAD: "😢",
  DISLIKE: "👎",
};

/** The emotes an activity takes, in the picker's order: no thumbs-down on what someone did. */
export type ActivityEmote = Exclude<Emote, "DISLIKE">;

export const ACTIVITY_EMOTES = [
  "LIKE",
  "LOVE",
  "LAUGH",
  "WOW",
  "SAD",
] as const satisfies ActivityEmote[];
