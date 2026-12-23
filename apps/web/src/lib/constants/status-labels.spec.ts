import { MEDIA_FILTER_STATUSES } from "@loomkeep/shared/contracts";
import { describe, expect, it } from "vitest";
import { MEDIA_STATUS_ORDER } from "./status-labels";

describe("MEDIA_STATUS_ORDER", () => {
  it("gives every status a way to be found in the library", () => {
    expect([...MEDIA_STATUS_ORDER].sort()).toEqual(
      [...MEDIA_FILTER_STATUSES].sort(),
    );
  });
});
