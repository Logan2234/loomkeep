import { describe, expect, it } from "vitest";
import { isHostedHostname } from "./hosted-instance";

describe("isHostedHostname", () => {
  it.each(["loomkeep.app", "staging.loomkeep.app"])("knows %s", (hostname) => {
    expect(isHostedHostname(hostname)).toBe(true);
  });

  it.each(["localhost", "nas.local", "loomkeep.example", "notloomkeep.app"])(
    "takes %s for a self-hosted instance",
    (hostname) => {
      expect(isHostedHostname(hostname)).toBe(false);
    },
  );
});
