import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// A request or response shape is a Nest class in apps/api, and the web reads
// it from the OpenAPI document generated from that class (docs/adr/0013).
// packages/shared/src/contracts keeps only what that document can't carry;
// the `…Dto` names it still declares are these shapes, each for its reason.
const SHARED_SHAPES: Record<string, string[]> = {
  // A dictionary keyed by list id: no fixed property for a class to name.
  "list.ts": ["ListMembershipDto"],
  // Generic over a domain's member type; each domain's classes instantiate it.
  "saga.ts": ["LibrarySagaDto", "LibrarySagasDto"],
  // Discriminated unions, which a single Swagger class can't describe.
  "stats.ts": ["PossessionBreakdownDto", "RatingVsCommunityDto"],
};

function declaredDtos(): Record<string, string[]> {
  const dir = join(__dirname, "../../../../packages/shared/src/contracts");
  return Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".spec.ts"))
      .map((file) => [
        file,
        [
          ...readFileSync(join(dir, file), "utf8").matchAll(
            /^export (?:interface|type) (\w+Dto)\b/gm,
          ),
        ]
          .map((match) => match[1])
          .sort(),
      ])
      .filter(([, names]) => names.length > 0),
  );
}

describe("shared contracts", () => {
  it("declare no request or response DTO but the shapes OpenAPI can't carry", () => {
    expect(declaredDtos()).toEqual(SHARED_SHAPES);
  });
});
