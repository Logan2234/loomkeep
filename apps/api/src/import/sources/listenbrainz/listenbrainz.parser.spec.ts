import { ErrorCode } from "@loomkeep/shared/catalog";
import { makeZip } from "../../../../test/make-zip";
import type { ListenBrainzListen } from "../../../music/providers/listenbrainz.provider";
import {
  type CompactListen,
  SESSION_GAP_SECONDS,
  albumListenings,
  parseListenBrainzExport,
  toCompactListen,
} from "./listenbrainz.parser";

const listen = (over: Partial<CompactListen>): CompactListen => ({
  at: 0,
  album: "rg1",
  release: null,
  track: "t1",
  title: "OK Computer",
  artist: "Radiohead",
  ...over,
});

const raw = (at: number, recording: string): ListenBrainzListen => ({
  listened_at: at,
  track_metadata: {
    track_name: recording,
    artist_name: "Radiohead",
    release_name: "OK Computer",
    mbid_mapping: { recording_mbid: recording, release_mbid: "r1" },
  },
});

describe("toCompactListen", () => {
  it("prefers what ListenBrainz mapped over what the player submitted", () => {
    expect(
      toCompactListen({
        listened_at: 10,
        track_metadata: {
          track_name: "Airbag",
          additional_info: {
            release_group_mbid: "submitted",
            recording_mbid: "rec-s",
          },
          mbid_mapping: {
            release_group_mbid: "mapped",
            recording_mbid: "rec-m",
          },
        },
      }),
    ).toMatchObject({ album: "mapped", track: "rec-m" });
  });

  it("tells tracks apart by name when no recording is known", () => {
    expect(
      toCompactListen({
        listened_at: 10,
        track_metadata: {
          track_name: " Airbag ",
          additional_info: { release_mbid: "r1" },
        },
      }),
    ).toMatchObject({ album: null, release: "r1", track: "airbag" });
  });

  it("drops a listen tied to no album", () => {
    expect(
      toCompactListen({
        listened_at: 10,
        track_metadata: { track_name: "Airbag" },
      }),
    ).toBeNull();
  });
});

describe("albumListenings", () => {
  it("cuts an album's listens into sessions at a long enough gap", () => {
    const [album] = albumListenings([
      listen({ at: 100, track: "a" }),
      listen({ at: 400, track: "b" }),
      listen({ at: 700, track: "b" }),
      listen({ at: 700 + SESSION_GAP_SECONDS + 1, track: "c" }),
    ]);

    expect(album.sessions).toEqual([
      { endedAt: 700, tracks: 2 },
      { endedAt: 700 + SESSION_GAP_SECONDS + 1, tracks: 1 },
    ]);
    expect(album.tracksHeard).toBe(3);
  });

  it("keeps each album apart, whatever plays in between", () => {
    const albums = albumListenings([
      listen({ at: 100, album: "rg1", track: "a" }),
      listen({ at: 200, album: "rg2", track: "x" }),
      listen({ at: 300, album: "rg1", track: "b" }),
    ]);

    expect(albums.find((a) => a.album === "rg1")?.sessions).toEqual([
      { endedAt: 300, tracks: 2 },
    ]);
  });

  it("leaves out listens whose album is still unknown", () => {
    expect(albumListenings([listen({ album: null, release: "r1" })])).toEqual(
      [],
    );
  });
});

describe("parseListenBrainzExport", () => {
  it("reads every month of the export, and nothing else", () => {
    const zip = makeZip([
      { name: "user.json", content: '{"username":"logan"}' },
      {
        name: "listens/2025/1.jsonl",
        content: `${JSON.stringify(raw(1, "a"))}\n${JSON.stringify(raw(2, "b"))}\n`,
        method: 8,
      },
      { name: "listens/2025/12.jsonl", content: JSON.stringify(raw(3, "c")) },
      { name: "feedback.jsonl", content: JSON.stringify(raw(4, "d")) },
    ]);

    expect(parseListenBrainzExport(zip).map((l) => l.track)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("refuses an archive without listens", () => {
    const zip = makeZip([{ name: "user.json", content: "{}" }]);

    expect(() => parseListenBrainzExport(zip)).toThrow(
      expect.objectContaining({ code: ErrorCode.ImportArchiveMissingFiles }),
    );
  });

  it("refuses a listens file that isn't JSON lines", () => {
    const zip = makeZip([{ name: "listens/2025/1.jsonl", content: "{nope" }]);

    expect(() => parseListenBrainzExport(zip)).toThrow(
      expect.objectContaining({ code: ErrorCode.ImportArchiveMalformed }),
    );
  });
});
