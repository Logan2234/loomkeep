import type { PodcastSource, PodcastStatus } from "@loomkeep/shared/enums";

// What the account export (`GET /users/me/export`) holds for each podcast entry,
// and for each episode listened to.

export interface DataExportPodcastEntry {
  podcast: {
    title: string;
    author: string | null;
    canonicalSource: PodcastSource;
    sourceId: string;
    externalIds: { source: string; externalId: string }[];
  };
  status: PodcastStatus;
  rating: number | null;
  notes: string | null;
  favorite: boolean;
  favoriteEpisodes: string[];
  startedAt: string | null;
  resumedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface DataExportPodcastListen {
  podcast: { title: string; sourceId: string };
  episodeGuid: string;
  episodeTitle: string;
  episodePublishedAt: string;
  listenedAt: string | null;
}
