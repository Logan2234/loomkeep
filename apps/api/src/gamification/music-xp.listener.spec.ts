import { XpReason } from "@loomkeep/shared/enums";
import {
  AlbumRelistenLoggedEvent,
  AlbumRelistenRemovedEvent,
} from "../music/music.events";
import { stubXp } from "../test-utils/stubs";
import { MusicXpListener } from "./music-xp.listener";

describe("MusicXpListener", () => {
  it("pays a relisten and takes it back when it is removed", async () => {
    const xp = stubXp();
    const music = new MusicXpListener(xp);

    await music.onRelistenLogged(new AlbumRelistenLoggedEvent("u1", "r1"));
    await music.onRelistenRemoved(new AlbumRelistenRemovedEvent("u1", "r1"));

    expect(xp.award).toHaveBeenCalledExactlyOnceWith(
      "u1",
      XpReason.ALBUM_RELISTENED,
      "r1",
    );
    expect(xp.revokeBySource).toHaveBeenCalledExactlyOnceWith(
      "u1",
      "MusicRelisten",
      ["r1"],
    );
  });
});
