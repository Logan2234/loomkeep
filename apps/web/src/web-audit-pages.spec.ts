import { expect, it, vi } from "vitest";
import { auditedPages } from "../../../.github/web-audit/pages.mjs";

// The audit runs weekly on main: without this, a new route with a parameter
// stops it days after its pull request.
it("gives the weekly audit an address, or a reason to skip, for every page", () => {
  vi.stubEnv("LIST_ID", "list");

  const { publicPages, appPages } = auditedPages();

  expect(publicPages).toContain("/login");
  expect([...publicPages, ...appPages].filter((p) => p.includes("["))).toEqual(
    [],
  );
});
