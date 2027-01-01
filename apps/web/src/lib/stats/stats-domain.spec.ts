import { m } from "#lib/paraglide/messages.js";
import type { StatsDomain } from "@loomkeep/shared/contracts";
import { describe, expect, it } from "vitest";
import { statusBucketLabel } from "./stats-domain";

describe("statusBucketLabel", () => {
  it("names each domain's steps as its library does", () => {
    const planned = (domain: StatsDomain) =>
      statusBucketLabel(domain, "PLANNED");
    expect(planned("MEDIA")).toBe(m.media_status_planned());
    expect(planned("GAMES")).toBe(m.game_status_backlog());
    expect(planned("BOOKS")).toBe(m.book_status_to_read());
    expect(planned("MUSIC")).toBe(m.music_status_to_listen());
    expect(planned("PODCASTS")).toBe(m.podcast_status_to_listen());
    expect(statusBucketLabel("BOOKS", "DONE")).toBe(m.book_status_read());
  });

  it("says a podcast is stopped, not dropped", () => {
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
