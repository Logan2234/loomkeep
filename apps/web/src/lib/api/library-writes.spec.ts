import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const SRC = new URL("../../", import.meta.url);

/** The calls that add, change or remove a library entry or what was watched. */
const WRITES =
  /\b(addWorkToLibrary|addWorksToLibrary|addWorksToList|bulk(Update|Delete)\w*Entries|(upsert|update|delete)(Library|Book|Game|Music)Entry|(un)?watchEpisode|(un)?watchSeason|watchThrough|batchEpisodeListens|listenThrough|undoEpisodeListens|batchEpisodeWatches|undoEpisodeWatches)\(/;

/** What refreshes every screen showing the library. */
const REFRESHES =
  /createEntryTrackingMutations\(|invalidate\s*\.(library|libraryEntry|searchResults|quickAdd|session|starterAnswer)\(/;

// Only mutes a release alert, and patches the one screen showing it.
const NOT_A_LIBRARY_CHANGE = "routes/app/calendar/calendar-alerts.svelte.ts";

// A write that only refreshed its own screen left the home page, the
// statistics and the lists on the old state until their next fetch.
it("refreshes the library after every write to it", () => {
  const stale = readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith(".svelte") || file.endsWith(".svelte.ts"))
    .filter((file) => file !== NOT_A_LIBRARY_CHANGE)
    .filter((file) => {
      const source = readFileSync(new URL(file, SRC), "utf8");
      return (
        source.includes("createApiMutation(") &&
        WRITES.test(source) &&
        !REFRESHES.test(source)
      );
    });

  expect(stale).toEqual([]);
});
