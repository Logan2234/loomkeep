import { expect, it } from "vitest";
import { isNativeFileShareAvailable, isNativeShareAvailable } from "./share";

// The real Capacitor: its Share and Filesystem plugins register a web
// implementation, which made every browser pass for the Android app.
it("leaves a plain browser its own share sheet and downloads", () => {
  expect(isNativeShareAvailable()).toBe(false);
  expect(isNativeFileShareAvailable()).toBe(false);
});
