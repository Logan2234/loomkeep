import type { PodcastSource, PodcastStatus } from "@loomkeep/shared/enums";

// What the account export (`GET /users/me/export`) holds for each podcast entry.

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
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}
