import { Emote, type Emote as EmoteT } from "@loomkeep/shared/enums";
import { IsIn } from "class-validator";

/** The emotes an activity takes: no thumbs-down on what someone did. */
export const ACTIVITY_EMOTES: EmoteT[] = [
  Emote.LIKE,
  Emote.LOVE,
  Emote.LAUGH,
  Emote.WOW,
  Emote.SAD,
];

export class ReactActivityBody {
  @IsIn(ACTIVITY_EMOTES)
  emote!: EmoteT;
}
