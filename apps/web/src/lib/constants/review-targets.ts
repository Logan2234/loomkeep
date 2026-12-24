import { DOMAINS } from "#lib/constants/domains.js";
import { m } from "#lib/paraglide/messages.js";
import { recordFrom } from "#lib/ui/object.js";
import { REVIEW_TARGET_DOMAIN } from "@loomkeep/shared/contracts";
import { WorkTargetType } from "@loomkeep/shared/enums";

export const REVIEW_TARGET_LABEL: Record<WorkTargetType, string> = {
  get MEDIA() {
    return DOMAINS.MEDIA.label;
  },
  get GAME() {
    return DOMAINS.GAMES.label;
  },
  get BOOK() {
    return DOMAINS.BOOKS.label;
  },
  get MUSIC() {
    return DOMAINS.MUSIC.label;
  },
  get PODCAST() {
    return DOMAINS.PODCASTS.label;
  },
  get SEASON() {
    return m.common_season();
  },
  get EPISODE() {
    return m.common_episode();
  },
};
export const REVIEW_TARGET_HUE = recordFrom(
  Object.values(WorkTargetType),
  (type) => DOMAINS[REVIEW_TARGET_DOMAIN[type]].accent,
);

export function activityTargetHue(type: string): string {
  return type === "MEDIA" ||
    type === "GAME" ||
    type === "BOOK" ||
    type === "MUSIC" ||
    type === "PODCAST"
    ? REVIEW_TARGET_HUE[type]
    : "var(--dim)";
}
