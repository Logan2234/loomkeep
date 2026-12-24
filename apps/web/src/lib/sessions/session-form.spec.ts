import { describe, expect, it } from "vitest";
import { cycleChoices, pagesUpdate } from "./session-form";

const words = {
  again: () => "again",
  resume: () => "resume",
  restartHelp: () => "",
  continueHelp: () => "",
  historyOnly: () => "history",
  historyOnlyHelp: () => "",
};
const actions = (status: string) =>
  cycleChoices(status, "READ", words).map((choice) => choice.action);

describe("cycleChoices", () => {
  it("asks nothing of a work in progress", () => {
    expect(actions("READING")).toEqual([]);
    expect(actions("TO_READ")).toEqual([]);
  });

  it("starts a finished work over first, and never resumes it", () => {
    expect(actions("READ")).toEqual(["RESTART", "HISTORY_ONLY"]);
  });

  it("resumes a dropped work first", () => {
    expect(actions("DROPPED")).toEqual(["CONTINUE", "RESTART", "HISTORY_ONLY"]);
  });
});

describe("pagesUpdate", () => {
  it("counts the pages of a range", () => {
    expect(pagesUpdate({ startPage: 142, endPage: 166 })).toEqual({
      startPage: 142,
      endPage: 166,
      pagesRead: 24,
    });
  });

  it("clears the range of a bare count", () => {
    expect(pagesUpdate({ pagesRead: 12 })).toEqual({
      pagesRead: 12,
      startPage: null,
      endPage: null,
    });
  });
});
