import {
  MEDIA_OWNERSHIP_STATUS_OPTIONS,
  ownershipSourceLabel,
} from "#lib/constants/ownership-sources.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { trackingFacts } from "./tracking-facts";

const nothing = {
  ownershipStatus: "NONE",
  ownershipSource: null,
  lentOut: false,
  loanPerson: null,
};
const facts = (over: Partial<typeof nothing | object>, ...others: string[]) =>
  trackingFacts(
    { ...nothing, ...over },
    MEDIA_OWNERSHIP_STATUS_OPTIONS,
    ...others,
  );

describe("trackingFacts", () => {
  it("is empty when nothing is filled in", () => {
    expect(facts({})).toBe("");
  });

  it("says how it is owned and who has it", () => {
    expect(
      facts({
        ownershipStatus: "PHYSICAL",
        lentOut: true,
        loanPerson: "Alice",
      }),
    ).toBe(
      `${m.ownership_physical()}, ${m.tracking_lent_to({ name: "Alice" })}`,
    );
    expect(facts({ ownershipStatus: "BORROWED", loanPerson: "Alice" })).toBe(
      `${m.ownership_borrowed_rented()}, ${m.tracking_borrowed_from({ name: "Alice" })}`,
    );
  });

  it("names a physical copy by its format alone", () => {
    expect(
      facts({ ownershipStatus: "PHYSICAL", ownershipSource: "BLU_RAY" }),
    ).toBe(ownershipSourceLabel("BLU_RAY"));
    expect(
      facts({ ownershipStatus: "STREAMING", ownershipSource: "Netflix" }),
    ).toBe(`${m.ownership_streaming()}, Netflix`);
  });

  it("adds what the domain records", () => {
    expect(facts({}, "PC")).toBe("PC");
  });
});
