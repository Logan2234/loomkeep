import { m } from "#lib/paraglide/messages.js";
import type {
  CreatorCreditKind,
  CreatorGroupKey,
} from "@loomkeep/shared/contracts";

/** A person's trade, as their page's tabs and the search name it. */
export const GROUP_LABELS: Record<CreatorGroupKey, () => string> = {
  DIRECTING: m.creator_group_directing,
  WRITING: m.creator_group_writing,
  PRODUCTION: m.creator_group_production,
  SOUND: m.creator_group_sound,
  CAMERA: m.creator_group_camera,
  EDITING: m.creator_group_editing,
  ART: m.creator_group_art,
  CREW: m.creator_group_crew,
  ACTING: m.creator_group_acting,
  ALBUMS: m.common_albums,
  EPS: m.creator_group_eps,
  LIVE: m.creator_group_live,
  COMPILATIONS: m.creator_group_compilations,
  SINGLES: m.creator_group_singles,
};

/** What an appearance or a mention under the works is. */
export const MENTION_LABELS: Partial<Record<CreatorCreditKind, () => string>> =
  {
    TV_APPEARANCE: m.creator_kind_tv_appearance,
    DOCUMENTARY: m.creator_kind_documentary,
    CAMEO: m.creator_kind_cameo,
    THANKS: m.creator_kind_thanks,
    ANTHOLOGY: m.creator_kind_anthology,
    OMNIBUS: m.creator_kind_omnibus,
  };
