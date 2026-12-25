import { m } from "#lib/paraglide/messages.js";
import { expect, it } from "vitest";
import { deviceName } from "./device-name";

it("names a device by its browser and system", () => {
  expect(
    deviceName(
      "Mozilla/5.0 (X11; Linux x86_64; rv:135.0) Gecko/20100101 Firefox/135.0",
    ),
  ).toBe(m.admin_user_device({ browser: "Firefox", system: "Linux" }));
  expect(deviceName("Mozilla/5.0 (Windows NT 10.0)")).toBe("Windows");
  expect(deviceName(null)).toBe(m.settings_sessions_unknown_device());
});
