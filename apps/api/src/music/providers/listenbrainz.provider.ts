import { ErrorCode } from "@loomkeep/shared/catalog";
import { Injectable } from "@nestjs/common";
import { AppException } from "../../common/app.exception";
import {
  ProviderHttpService,
  type ProviderHttpClient,
} from "../../quota/provider-http.service";
import { COVER_ART_URL } from "./musicbrainz.provider";

const LISTENBRAINZ_API_URL = "https://api.listenbrainz.org";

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

/** One listen as ListenBrainz serves it: its API and its export alike. */
export interface ListenBrainzListen {
  listened_at: number;
  track_metadata?: {
    track_name?: string;
    artist_name?: string;
    release_name?: string;
    additional_info?: {
      recording_mbid?: string;
      release_mbid?: string;
      release_group_mbid?: string;
    };
    mbid_mapping?: {
      recording_mbid?: string;
      release_mbid?: string;
      release_group_mbid?: string;
    } | null;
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
      // Its API asks every client for one call per second at most.
      minIntervalMs: 1000,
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

  /**
   * How many listens the user has, or null when ListenBrainz knows no such
   * user. Usernames are MusicBrainz's: spaces and most characters allowed.
   */
  async listenCount(userName: string): Promise<number | null> {
    try {
      const data = await this.client.fetchJson<{
        payload?: { count?: number };
      }>(
        `${LISTENBRAINZ_API_URL}/1/user/${encodeURIComponent(userName)}/listen-count`,
        { headers: { Accept: "application/json" } },
        { notFoundMessage: `ListenBrainz user ${userName} not found` },
      );
      return data.payload?.count ?? 0;
    } catch (err) {
      if (
        err instanceof AppException &&
        err.code === ErrorCode.CatalogItemNotFound
      ) {
        return null;
      }

      throw err;
    }
  }

  /** Up to `count` listens before `maxTs` (epoch seconds), newest first. */
  async listensBefore(
    userName: string,
    maxTs: number | null,
    count: number,
  ): Promise<ListenBrainzListen[]> {
    const params = new URLSearchParams({ count: String(count) });
    if (maxTs !== null) params.set("max_ts", String(maxTs));
    const data = await this.client.fetchJson<{
      payload?: { listens?: ListenBrainzListen[] };
    }>(
      `${LISTENBRAINZ_API_URL}/1/user/${encodeURIComponent(userName)}/listens?${params}`,
      { headers: { Accept: "application/json" } },
    );
    return data.payload?.listens ?? [];
  }
}
