import type {
  CreatorSearchHitDto,
  WorkSearchHitDto,
} from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import { bestMatch } from "./best-match";

const work = (title: string) => ({ title }) as WorkSearchHitDto;
const creator = (name: string, strong = true) =>
  ({ name, strong }) as CreatorSearchHitDto;

describe("bestMatch", () => {
  it("prefers a work titled as typed to a franchise of that name", () => {
    expect(bestMatch("dune", [work("Dune")], [creator("Dune")])).toEqual({
      kind: "work",
      hit: work("Dune"),
    });
  });

  it("answers with the person named, whatever the accents and case", () => {
    const herge = creator("Hergé");
    expect(bestMatch(" herge ", [work("Moi, Hergé")], [herge])).toEqual({
      kind: "creator",
      hit: herge,
    });
  });

  it("falls back on the first work, not on a namesake or a near name", () => {
    const first = work("Villeneuve");
    expect(
      bestMatch(
        "denis villeneuve",
        [first],
        [creator("Denis Villeneuve", false), creator("Gilles Villeneuve")],
      ),
    ).toEqual({ kind: "work", hit: first });
    expect(bestMatch("zzz", [], [creator("Zed")])).toBeNull();
  });
});
