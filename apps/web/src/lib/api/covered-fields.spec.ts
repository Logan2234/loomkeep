import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const SRC = new URL("../../", import.meta.url);

// `coveredFields` silences the general message because the field shows its
// own: declared without `fieldErrors`, the refusal shows nowhere.
it("only covers fields where their errors are shown", () => {
  const silent = readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".svelte"))
    .filter((file) => {
      const source = readFileSync(new URL(file, SRC), "utf8");
      return (
        source.includes("coveredFields:") && !source.includes(".fieldErrors")
      );
    });

  expect(silent).toEqual([]);
});
