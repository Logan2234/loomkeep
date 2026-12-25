import { expect, it } from "vitest";
import { isNativeScanAvailable } from "./scan";

// The real plugin on purpose: it also registers itself for browsers, where
// Google's scanner always refuses to start.
it("leaves the scan to the web's own reader in a browser", () => {
  expect(isNativeScanAvailable()).toBe(false);
});
