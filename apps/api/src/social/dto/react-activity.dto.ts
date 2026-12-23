import { ACTIVITY_EMOTES } from "@loomkeep/shared/catalog";
import type { Emote } from "@loomkeep/shared/enums";
import { IsIn } from "class-validator";

export class ReactActivityBody {
  @IsIn(ACTIVITY_EMOTES)
  emote!: Emote;
}
