import type { CreatorWorkDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { personProgress } from "./person-progress";

const film = (over: Partial<CreatorWorkDto> = {}) =>
  ({
    domain: "MEDIA",
    kind: "WORK",
    status: null,
    upcoming: false,
    title: "Enemy",
    ...over,
  }) as CreatorWorkDto;

describe("personProgress", () => {
  it("counts what's seen, shorts and announcements aside, and names what's planned", () => {
    expect(
      personProgress([
        film({ status: "COMPLETED" }),
        film({ status: "UP_TO_DATE" }),
        film(),
        film({ status: "PLANNED", title: "Dune" }),
        film({ kind: "SHORT" }),
        film({ upcoming: true, status: "PLANNED", title: "Rama" }),
      ]),
    ).toEqual({
      title: m.media_saga_progress_many({ seen: 2, total: 4 }),
      text: m.creator_progress_left_with({ count: 2, title: "Dune" }),
      share: 0.5,
      done: false,
    });
  });

  it("says nothing before the first one, and is done with the last", () => {
    expect(personProgress([film(), film({ status: "PLANNED" })])).toBeNull();
    expect(
      personProgress([film({ domain: "BOOKS", status: "READ" })]),
    ).toMatchObject({
      title: m.book_saga_progress_one({ seen: 1, total: 1 }),
      text: null,
      done: true,
    });
  });
});
