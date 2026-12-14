import { m } from "#lib/paraglide/messages.js";
import {
  MUSIC_ALBUM_TYPES,
  type MusicAlbumType,
} from "@loomkeep/shared/contracts";

const ALBUM_TYPE_LABEL: Record<MusicAlbumType, () => string> = {
  Album: m.music_album_type_album,
  EP: m.music_album_type_ep,
  Single: m.music_album_type_single,
  Broadcast: m.music_album_type_broadcast,
  Other: m.common_other,
};

/** The release types an album can have, for the music library's filter. */
export const ALBUM_TYPE_OPTIONS = MUSIC_ALBUM_TYPES.map((value) => ({
  value,
  get label() {
    return ALBUM_TYPE_LABEL[value]();
  },
}));

/** A stored release type in the reader's language, or as stored if unknown. */
export const albumTypeLabel = (albumType: string): string =>
  ALBUM_TYPE_LABEL[albumType as MusicAlbumType]?.() ?? albumType;
