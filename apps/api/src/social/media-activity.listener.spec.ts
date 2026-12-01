import { vi } from "vitest";
import {
  EpisodeLoggedEvent,
  FilmReplayLoggedEvent,
  SeasonFinishedEvent,
} from "../media/media.events";
import type { ActivityService } from "./activity.service";
import { MediaActivityListener } from "./media-activity.listener";

describe("MediaActivityListener", () => {
  function listener() {
    const emit = vi.fn();
    const media = new MediaActivityListener({
      emit,
    } as unknown as ActivityService);
    return { emit, media };
  }

  it("posts a finished season to the home feed", async () => {
    const { emit, media } = listener();

    await media.onSeasonFinished(new SeasonFinishedEvent("u1", "m1", 3));

    expect(emit).toHaveBeenCalledExactlyOnceWith({
      userId: "u1",
      type: "SEASON_FINISHED",
      domain: "MEDIA",
      targetType: "MEDIA",
      targetId: "m1",
      level: "SEASON",
      data: { seasonNumber: 3 },
      homeFeed: true,
    });
  });

  it("posts the progress of an episode logged on its own", async () => {
    const { emit, media } = listener();

    await media.onEpisodeLogged(new EpisodeLoggedEvent("u1", "m1"));

    expect(emit).toHaveBeenCalledExactlyOnceWith({
      userId: "u1",
      type: "PROGRESS",
      domain: "MEDIA",
      targetType: "MEDIA",
      targetId: "m1",
      level: "EPISODE",
      homeFeed: true,
    });
  });

  it("posts a film seen again", async () => {
    const { emit, media } = listener();

    await media.onFilmReplayLogged(new FilmReplayLoggedEvent("u1", "r1", "m1"));

    expect(emit).toHaveBeenCalledExactlyOnceWith({
      userId: "u1",
      type: "REWATCHED",
      domain: "MEDIA",
      targetType: "MEDIA",
      targetId: "m1",
      homeFeed: true,
    });
  });
});
