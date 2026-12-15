import { Injectable } from "@nestjs/common";
import {
  ProviderHttpService,
  type ProviderHttpClient,
} from "../../quota/provider-http.service";

const LISTENBRAINZ_API_URL = "https://api.listenbrainz.org";
const COVER_ART_URL = "https://coverartarchive.org";

interface ListenBrainzReleaseGroupStats {
  payload?: {
    release_groups?: {
      artist_name: string;
      caa_release_mbid: string | null;
      release_group_mbid: string | null;
      release_group_name: string;
    }[];
  };
}

/** An album of the ranking, keyed by its MusicBrainz release group. */
export interface RankedAlbum {
  sourceId: string;
  title: string;
  artist: string;
  coverUrl: string;
}

/**
 * ListenBrainz, MetaBrainz's listening history: what its users listened to
 * most, the popularity MusicBrainz itself doesn't carry. Its data is CC0.
 */
@Injectable()
export class ListenBrainzProvider {
  private readonly client: ProviderHttpClient;

  constructor(http: ProviderHttpService) {
    this.client = http.client({
      provider: "listenbrainz",
      sourceLabel: "ListenBrainz",
      identify: true,
    });
  }

  /**
   * The albums most listened to of all time, for the starter deck (UX-09).
   * The ranking carries no release type: a single can come up.
   */
  async mostListenedAlbums(
    offset: number,
    count: number,
  ): Promise<RankedAlbum[]> {
    const params = new URLSearchParams({
      range: "all_time",
      offset: String(offset),
      count: String(count),
    });
    const data = await this.client.fetchJson<ListenBrainzReleaseGroupStats>(
      `${LISTENBRAINZ_API_URL}/1/stats/sitewide/release-groups?${params}`,
      { headers: { Accept: "application/json" } },
    );

    return (data.payload?.release_groups ?? []).flatMap((group) =>
      group.release_group_mbid
        ? [
            {
              sourceId: group.release_group_mbid,
              title: group.release_group_name,
              artist: group.artist_name,
              coverUrl: group.caa_release_mbid
                ? `${COVER_ART_URL}/release/${group.caa_release_mbid}/front-250`
                : `${COVER_ART_URL}/release-group/${group.release_group_mbid}/front-250`,
            },
          ]
        : [],
    );
  }
}
