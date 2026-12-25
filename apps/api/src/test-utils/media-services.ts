import type { EventsGateway } from "../events/events.gateway";
import type { AchievementService } from "../gamification/achievements/achievement.service";
import type { XpService } from "../gamification/xp.service";
import type { ListItemService } from "../lists/list-item.service";
import { MediaBrowseService } from "../media/media-browse.service";
import { MediaDetailService } from "../media/media-detail.service";
import { MediaEpisodesService } from "../media/media-episodes.service";
import type { MediaItemService } from "../media/media-item.service";
import { MediaLibraryService } from "../media/media-library.service";
import { MediaProgressService } from "../media/media-progress.service";
import { MediaTranslationService } from "../media/media-translation.service";
import { MediaWatchBatchService } from "../media/media-watch-batch.service";
import type { PrismaService } from "../prisma/prisma.service";
import { RatingService } from "../reviews/rating.service";
import type { ReviewService } from "../reviews/review.service";
import type { ActivityService } from "../social/activity.service";
import type { AgeGateService } from "../users/age-gate.service";
import { entryEventBus } from "./entry-event-bus";

/** The media services wired together from the same dependencies, as in MediaModule. */
export function mediaServices(
  prisma: PrismaService,
  mediaItems: MediaItemService,
  ageGate: AgeGateService,
  reviews: ReviewService,
  activity: ActivityService,
  xp: XpService,
  achievements: AchievementService,
  events: EventsGateway,
  lists: ListItemService,
) {
  const bus = entryEventBus({ xp, activity, achievements });
  const progress = new MediaProgressService(prisma, bus);
  const episodes = new MediaEpisodesService(prisma, bus, progress);
  const watchBatches = new MediaWatchBatchService(
    prisma,
    bus,
    progress,
    episodes,
  );
  const detail = new MediaDetailService(
    prisma,
    mediaItems,
    mediaItems as unknown as MediaTranslationService,
    ageGate,
    reviews as unknown as RatingService,
    progress,
  );
  const browse = new MediaBrowseService(
    prisma,
    mediaItems as unknown as MediaTranslationService,
    reviews as unknown as RatingService,
    progress,
  );
  const library = new MediaLibraryService(
    prisma,
    mediaItems,
    ageGate,
    reviews as unknown as RatingService,
    bus,
    events,
    lists,
    progress,
    episodes,
    browse,
  );
  return { progress, episodes, watchBatches, detail, browse, library };
}

// Public members only: the classes share private fields (prisma, xp…), and
// an intersection of classes with the same private field is never.
type Public<T> = Pick<T, keyof T>;
export type MediaFacade = Public<MediaLibraryService> &
  Public<MediaBrowseService> &
  Public<MediaEpisodesService> &
  Public<MediaWatchBatchService> &
  Public<MediaDetailService> &
  Public<MediaProgressService>;

/**
 * One object answering every media service's methods, for specs that test
 * the media library end to end: each call goes to the service that owns the
 * method. To spy on a call between services, spy on mediaServices()'s
 * instances instead.
 */
export function mediaFacade(
  ...dependencies: Parameters<typeof mediaServices>
): MediaFacade {
  const facade: Record<string, unknown> = {};

  for (const service of Object.values(mediaServices(...dependencies))) {
    const prototype = Object.getPrototypeOf(service) as object;

    for (const name of Object.getOwnPropertyNames(prototype)) {
      if (name === "constructor" || name in facade) continue;
      const member = (service as unknown as Record<string, unknown>)[name];
      if (typeof member === "function") facade[name] = member.bind(service);
    }
  }

  return facade as MediaFacade;
}
