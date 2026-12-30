import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { statusBucketLabel } from "./stats-domain";

describe("statusBucketLabel", () => {
  it("names a podcast's steps as its library does, and no other's", () => {
    expect(statusBucketLabel("PODCASTS", "IN_PROGRESS")).toBe(
      m.podcast_status_listening(),
    );
    expect(statusBucketLabel("PODCASTS", "DROPPED")).toBe(
      m.podcast_status_dropped(),
    );
    expect(statusBucketLabel("MUSIC", "DROPPED")).toBe(
      m.library_status_dropped(),
    );
  });
});
