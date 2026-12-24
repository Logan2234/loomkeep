import { describe, expect, it } from "vitest";
import { MAX_SESSION_DURATION_MINUTES } from "../contracts/session";
import { timerMinutes } from "./session-timer";

describe("timerMinutes", () => {
  it.each([
    [0, 1],
    [1, 1],
    [60, 1],
    [61, 2],
    [600000, MAX_SESSION_DURATION_MINUTES],
  ])(
    "converts %i seconds to %i minutes within the session bounds",
    (seconds, expected) => expect(timerMinutes(seconds)).toBe(expected),
  );
});
