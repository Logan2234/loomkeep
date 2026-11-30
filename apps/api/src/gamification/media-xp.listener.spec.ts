import { XpReason } from "@loomkeep/shared/enums";
import {
  EpisodesWatchedEvent,
  EpisodeWatchesRemovedEvent,
  FilmReplayLoggedEvent,
  FilmReplayRemovedEvent,
  SeasonCompletionSyncedEvent,
  SeriesCompletionSyncedEvent,
} from "../media/media.events";
import { stubAchievements, stubXp } from "../test-utils/stubs";
import { ACHIEVEMENT_KEYS_BY_XP_REASON } from "./achievements/triggers";
import { MediaXpListener } from "./media-xp.listener";
import { seasonCompletedXp, seriesCompletedXp } from "./xp-rules";

describe("MediaXpListener", () => {
  function listener() {
    const xp = stubXp();
    const achievements = stubAchievements();
    return { xp, achievements, media: new MediaXpListener(xp, achievements) };
  }

  it("pays new episode watches and checks their achievements, nothing for none", async () => {
    const { xp, achievements, media } = listener();

    await media.onEpisodesWatched(new EpisodesWatchedEvent("u1", []));
    await media.onEpisodesWatched(new EpisodesWatchedEvent("u1", ["w1", "w2"]));

    expect(xp.awardMany).toHaveBeenCalledExactlyOnceWith(
      "u1",
      XpReason.EPISODE_WATCHED,
      ["w1", "w2"],
    );
    expect(achievements.evaluate).toHaveBeenCalledExactlyOnceWith(
      "u1",
      ACHIEVEMENT_KEYS_BY_XP_REASON[XpReason.EPISODE_WATCHED],
    );
  });

  it("pays a completed season by its episodes and takes it back once it isn't", async () => {
    const { xp, media } = listener();

    await media.onSeasonCompletionSynced(
      new SeasonCompletionSyncedEvent("u1", "s1", true, 12),
    );
    await media.onSeasonCompletionSynced(
      new SeasonCompletionSyncedEvent("u1", "s1", false, 0),
    );

    expect(xp.award).toHaveBeenCalledExactlyOnceWith(
      "u1",
      XpReason.SEASON_COMPLETED,
      "s1",
      seasonCompletedXp(12),
    );
    expect(xp.revokeBySource).toHaveBeenCalledExactlyOnceWith("u1", "Season", [
      "s1",
    ]);
  });

  it("pays a completed series by its seasons with its achievements, and takes it back", async () => {
    const { xp, achievements, media } = listener();

    await media.onSeriesCompletionSynced(
      new SeriesCompletionSyncedEvent("u1", "e1", true, 3),
    );
    await media.onSeriesCompletionSynced(
      new SeriesCompletionSyncedEvent("u1", "e1", false, 0),
    );

    expect(xp.award).toHaveBeenCalledExactlyOnceWith(
      "u1",
      XpReason.SERIES_COMPLETED,
      "e1",
      seriesCompletedXp(3),
    );
    expect(achievements.evaluate).toHaveBeenCalledOnce();
    expect(xp.revokeBySource).toHaveBeenCalledExactlyOnceWith(
      "u1",
      "MediaEntry",
      ["e1"],
    );
  });

  it("revokes removed watches, and pays and takes back a film's rewatch", async () => {
    const { xp, media } = listener();

    await media.onEpisodeWatchesRemoved(
      new EpisodeWatchesRemovedEvent("u1", ["w1"]),
    );
    await media.onFilmReplayLogged(new FilmReplayLoggedEvent("u1", "r1", "m1"));
    await media.onFilmReplayRemoved(new FilmReplayRemovedEvent("u1", "r1"));

    expect(xp.award).toHaveBeenCalledExactlyOnceWith(
      "u1",
      XpReason.MOVIE_REPLAYED,
      "r1",
    );
    expect(vi.mocked(xp.revokeBySource).mock.calls).toEqual([
      ["u1", "EpisodeWatch", ["w1"]],
      ["u1", "MovieReplay", ["r1"]],
    ]);
  });
});
