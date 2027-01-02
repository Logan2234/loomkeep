import type { StatsStatusBucket } from "@loomkeep/shared/contracts";
import type {
  BookStatus,
  EntryStatus,
  GameStatus,
  MusicStatus,
  PodcastStatus,
} from "@loomkeep/shared/enums";

/**
 * Maps each domain's own status enum onto the shared stats vocabulary, so a
 * cross-domain view can sum counts without knowing every domain's states.
 * UP_TO_DATE (caught up, still airing) reads as DONE — the viewer has seen
 * everything there is to see, same intent as COMPLETED.
 */
export function bucketizeEntryStatus(status: EntryStatus): StatsStatusBucket {
  switch (status) {
    case "WATCHING":
    case "REWATCHING":
      return "IN_PROGRESS";
    case "COMPLETED":
    case "UP_TO_DATE":
      return "DONE";
    case "PLANNED":
      return "PLANNED";
    case "DROPPED":
      return "DROPPED";
  }
}

export function bucketizeGameStatus(status: GameStatus): StatsStatusBucket {
  switch (status) {
    case "BACKLOG":
      return "PLANNED";
    case "PLAYING":
    case "ONGOING":
    case "PAUSED":
      return "IN_PROGRESS";
    case "COMPLETED":
      return "DONE";
    case "DROPPED":
      return "DROPPED";
  }
}

export function bucketizeBookStatus(status: BookStatus): StatsStatusBucket {
  switch (status) {
    case "TO_READ":
      return "PLANNED";
    case "READING":
    case "PAUSED":
      return "IN_PROGRESS";
    case "READ":
      return "DONE";
    case "DROPPED":
      return "DROPPED";
  }
}

export function bucketizeMusicStatus(status: MusicStatus): StatsStatusBucket {
  switch (status) {
    case "TO_LISTEN":
      return "PLANNED";
    case "LISTENING":
      return "IN_PROGRESS";
    case "LISTENED":
      return "DONE";
    case "DROPPED":
      return "DROPPED";
  }
}

export function bucketizePodcastStatus(
  status: PodcastStatus,
): StatsStatusBucket {
  switch (status) {
    case "TO_LISTEN":
      return "PLANNED";
    case "LISTENING":
      return "IN_PROGRESS";
    case "LISTENED":
      return "DONE";
    case "DROPPED":
      return "DROPPED";
  }
}
