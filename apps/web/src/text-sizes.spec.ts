import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// A size in px follows neither the computer's smaller text, nor the density
// setting, nor the system's font size in the Android app (DESIGN.md, Type).
it("sizes text in rem, never in px", () => {
  const offenders = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(svelte|ts)$/.test(file) && !file.endsWith(".spec.ts"))
    .filter((file) =>
      /\btext-\[[\d.]+px\]/.test(readFileSync(`src/${file}`, "utf8")),
    );

  expect(offenders).toEqual([]);
});
