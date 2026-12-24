import { XpReason } from "@loomkeep/shared/enums";
import { stubAchievements, stubXp } from "../test-utils/stubs";
import {
  CycleCompletionChangedEvent,
  EntryAddedEvent,
  EntryCompletionChangedEvent,
  EntryRemovedEvent,
} from "../work/entry.events";
import { ACHIEVEMENT_KEYS_BY_XP_REASON } from "./achievements/triggers";
import { EntryXpListener } from "./entry-xp.listener";
import { gameFinishedXp, replayXp } from "./xp-rules";

describe("EntryXpListener", () => {
  it("awards WORK_ADDED, and DOMAIN_STARTED on the domain's first entry", async () => {
    const xp = stubXp();
    const listener = new EntryXpListener(xp, stubAchievements());

    await listener.onEntryAdded(new EntryAddedEvent("u1", "MUSIC", "e1", true));
    await listener.onEntryAdded(
      new EntryAddedEvent("u1", "MUSIC", "e2", false),
    );

    expect(xp.award).toHaveBeenCalledWith("u1", XpReason.WORK_ADDED, "e1");
    expect(xp.award).toHaveBeenCalledWith("u1", XpReason.WORK_ADDED, "e2");
    expect(xp.award).toHaveBeenCalledWith(
      "u1",
      XpReason.DOMAIN_STARTED,
      "MUSIC",
    );
    expect(xp.award).toHaveBeenCalledTimes(3);
  });

  it("evaluates on any added work the achievements that count tracked titles, whatever their status", async () => {
    const achievements = stubAchievements();

    await new EntryXpListener(stubXp(), achievements).onEntryAdded(
      new EntryAddedEvent("u1", "MUSIC", "e1", true),
    );

    expect(achievements.evaluate).toHaveBeenCalledExactlyOnceWith(
      "u1",
      expect.arrayContaining(["omnivore", "genres_bronze", "decades_bronze"]),
    );
  });

  it("awards a listened album, and nothing for a domain without a rule yet", async () => {
    const xp = stubXp();
    const listener = new EntryXpListener(xp, stubAchievements());

    await listener.onEntryCompletionChanged(
      new EntryCompletionChangedEvent("u1", "MUSIC", "e1", true),
    );
    await listener.onEntryCompletionChanged(
      new EntryCompletionChangedEvent("u1", "GAMES", "e2", true),
    );

    expect(xp.award).toHaveBeenCalledExactlyOnceWith(
      "u1",
      XpReason.ALBUM_LISTENED,
      "e1",
    );
  });

  it("takes back the XP of a film or an album no longer finished", async () => {
    const xp = stubXp();
    const listener = new EntryXpListener(xp, stubAchievements());

    await listener.onEntryCompletionChanged(
      new EntryCompletionChangedEvent("u1", "MEDIA", "e1", false),
    );
    await listener.onEntryCompletionChanged(
      new EntryCompletionChangedEvent("u1", "MUSIC", "e2", false),
    );

    expect(xp.award).not.toHaveBeenCalled();
    expect(vi.mocked(xp.revokeBySource).mock.calls).toEqual([
      ["u1", "MediaEntry", ["e1"]],
      ["u1", "MusicEntry", ["e2"]],
    ]);
  });

  it("takes back the XP of the entry and of every row it took", async () => {
    const xp = stubXp();

    await new EntryXpListener(xp, stubAchievements()).onEntryRemoved(
      new EntryRemovedEvent("u1", "MUSIC", "e1", [
        { model: "MusicEntry", ids: ["e1"] },
        { model: "Review", ids: ["r1"] },
      ]),
    );

    expect(vi.mocked(xp.revokeBySource).mock.calls).toEqual([
      ["u1", "Entry", ["e1"]],
      ["u1", "MusicEntry", ["e1"]],
      ["u1", "Review", ["r1"]],
    ]);
  });

  it("pays a finished reading by the book's length, a reread half, and takes it back when reopened", async () => {
    const xp = stubXp();
    const achievements = stubAchievements();
    const listener = new EntryXpListener(xp, achievements);

    await listener.onCycleCompletionChanged(
      new CycleCompletionChangedEvent(
        "u1",
        "BOOKS",
        { id: "r1", number: 1 },
        true,
        300,
      ),
    );
    await listener.onCycleCompletionChanged(
      new CycleCompletionChangedEvent(
        "u1",
        "BOOKS",
        { id: "r2", number: 2 },
        true,
        300,
      ),
    );
    await listener.onCycleCompletionChanged(
      new CycleCompletionChangedEvent(
        "u1",
        "BOOKS",
        { id: "r2", number: 2 },
        false,
        300,
      ),
    );

    expect(vi.mocked(xp.award).mock.calls).toEqual([
      ["u1", XpReason.BOOK_FINISHED, "r1", 150],
      ["u1", XpReason.BOOK_REPLAYED, "r2", 75],
    ]);
    expect(achievements.evaluate).toHaveBeenCalledTimes(2);
    expect(xp.revokeBySource).toHaveBeenCalledExactlyOnceWith(
      "u1",
      "BookReading",
      ["r2"],
    );
  });

  it("pays a finished game by IGDB's time to beat, a replay half", async () => {
    const xp = stubXp();
    const listener = new EntryXpListener(xp, stubAchievements());

    await listener.onCycleCompletionChanged(
      new CycleCompletionChangedEvent(
        "u1",
        "GAMES",
        { id: "p1", number: 1 },
        true,
        600,
      ),
    );
    await listener.onCycleCompletionChanged(
      new CycleCompletionChangedEvent(
        "u1",
        "GAMES",
        { id: "p2", number: 2 },
        true,
        null,
      ),
    );
    await listener.onCycleCompletionChanged(
      new CycleCompletionChangedEvent(
        "u1",
        "GAMES",
        { id: "p1", number: 1 },
        false,
        600,
      ),
    );

    expect(vi.mocked(xp.award).mock.calls).toEqual([
      // 100 + 8 per hour over 10 hours.
      ["u1", XpReason.GAME_FINISHED, "p1", 180],
      // Unknown length: half the rule's flat amount.
      ["u1", XpReason.GAME_REPLAYED, "p2", replayXp(gameFinishedXp(null))],
    ]);
    expect(xp.revokeBySource).toHaveBeenCalledExactlyOnceWith(
      "u1",
      "GamePlaythrough",
      ["p1"],
    );
  });

  it("pays a watched film or a listened album and evaluates their achievements", async () => {
    const xp = stubXp();
    const achievements = stubAchievements();
    const listener = new EntryXpListener(xp, achievements);

    await listener.onEntryCompletionChanged(
      new EntryCompletionChangedEvent("u1", "MEDIA", "e1", true),
    );
    await listener.onEntryCompletionChanged(
      new EntryCompletionChangedEvent("u1", "MUSIC", "e2", true),
    );

    expect(vi.mocked(xp.award).mock.calls).toEqual([
      ["u1", XpReason.MOVIE_WATCHED, "e1"],
      ["u1", XpReason.ALBUM_LISTENED, "e2"],
    ]);
    expect(vi.mocked(achievements.evaluate).mock.calls).toEqual([
      ["u1", ACHIEVEMENT_KEYS_BY_XP_REASON[XpReason.MOVIE_WATCHED]],
      ["u1", expect.arrayContaining(["well_rounded"])],
    ]);
  });
});
