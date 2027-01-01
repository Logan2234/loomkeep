import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { statusChoices } from "./status-choices";

const choices = (
  status: LibraryEntryDto["status"],
  type: LibraryEntryDto["mediaItem"]["type"] = "SERIES",
) => statusChoices({ status, mediaItem: { type } }).map(({ value }) => value);

describe("statusChoices", () => {
  it("only offers to rewatch a series caught up with", () => {
    expect(choices("COMPLETED")).toEqual(["COMPLETED", "REWATCHING"]);
    expect(choices("UP_TO_DATE")).toEqual([
      "UP_TO_DATE",
      "REWATCHING",
      "DROPPED",
    ]);
    for (const status of ["PLANNED", "WATCHING", "DROPPED"] as const)
      expect(choices(status)).toEqual(["COMPLETED", "DROPPED"]);
    expect(choices("COMPLETED", "MOVIE")).toEqual(["COMPLETED", "DROPPED"]);
  });

  it("names a rewatch under way as a status, one to start as an action", () => {
    const label = (status: LibraryEntryDto["status"]) =>
      statusChoices({ status, mediaItem: { type: "ANIME" } }).find(
        ({ value }) => value === "REWATCHING",
      )?.label;
    expect(label("REWATCHING")).toBe(m.media_status_rewatching());
    expect(label("COMPLETED")).toBe(m.media_rewatch());
  });
});
