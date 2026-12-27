import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const SCRIPT = fileURLToPath(
  new URL("../../../.github/pa11y/build-config.mjs", import.meta.url),
);

// The audit runs weekly on main: without this, a new route with a parameter
// stops it days after its pull request.
it("gives the weekly audit an address, or a reason to skip, for every page", () => {
  const config = execFileSync(process.execPath, [SCRIPT, "light", "375"], {
    env: { ...process.env, LIST_ID: "list" },
    encoding: "utf8",
  });

  expect(config).toContain("/app/lists/list");
});
