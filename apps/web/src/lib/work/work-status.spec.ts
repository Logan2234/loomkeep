import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { statusText } from "./work-status";

describe("statusText", () => {
  it("says a film is watched and a series finished", () => {
    const status = { domain: "MEDIA", status: "COMPLETED" } as const;
    expect(statusText({ ...status, movie: true })).toEqual({
      label: m.work_seen_once(),
      tone: "text-success",
    });
    expect(statusText(status).label).toBe(m.library_status_completed());
  });

  it("colours what is still ahead, and what was dropped", () => {
    expect(statusText({ domain: "GAMES", status: "PLAYING" }).tone).toBe(
      "text-accent",
    );
    expect(statusText({ domain: "BOOKS", status: "DROPPED" }).tone).toBe(
      "text-danger",
    );
  });
});
