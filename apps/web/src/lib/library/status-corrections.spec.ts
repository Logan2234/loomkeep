import { describe, expect, it } from "vitest";
import {
  cycleAwareStatusCorrections,
  getStatusCorrections,
} from "./status-corrections";

const BOOK_STATUSES = ["TO_READ", "READING", "READ", "DROPPED"] as const;
const GAME_STATUSES = ["BACKLOG", "PLAYING", "COMPLETED", "DROPPED"] as const;
const MUSIC_STATUSES = [
  "TO_LISTEN",
  "LISTENING",
  "LISTENED",
  "DROPPED",
] as const;

describe("getStatusCorrections", () => {
  it("offers every other status, in progress included", () => {
    expect(getStatusCorrections(MUSIC_STATUSES, "LISTENING")).toEqual([
      "TO_LISTEN",
      "LISTENED",
      "DROPPED",
    ]);
    expect(getStatusCorrections(BOOK_STATUSES, "DROPPED")).toEqual([
      "TO_READ",
      "READING",
      "READ",
    ]);
  });
});

describe("cycle-aware corrections", () => {
  it("does not reset a work with an active session history", () => {
    expect(
      cycleAwareStatusCorrections(GAME_STATUSES, "PLAYING", "BACKLOG", [
        { status: "ACTIVE", sessionCount: 1 },
      ]),
    ).toEqual(["COMPLETED", "DROPPED"]);
    expect(
      cycleAwareStatusCorrections(BOOK_STATUSES, "READING", "TO_READ", [
        { status: "ACTIVE", sessionCount: 1 },
      ]),
    ).toEqual(["READ", "DROPPED"]);
  });

  it("allows reset for empty active cycles and completed historical cycles", () => {
    expect(
      cycleAwareStatusCorrections(GAME_STATUSES, "PLAYING", "BACKLOG", [
        { status: "ACTIVE", sessionCount: 0 },
        { status: "COMPLETED", sessionCount: 3 },
      ]),
    ).toEqual(["BACKLOG", "COMPLETED", "DROPPED"]);
  });
});
