import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Tailwind drops a colour it doesn't know without a word: a hover written with
// one never shows.
const FAMILIES = "bg|text|border|ring|fill|stroke|decoration";
const TOKENS =
  "surface|bg|fg|soft|dim|hover|btn|accent|border|danger|success|warning";

describe("the theme's colours in the markup", () => {
  it("are all declared in app.css", () => {
    const css = readFileSync("src/app.css", "utf8");
    const known = new Set(
      [...css.matchAll(/--color-([a-z\d-]+):/g)].map(([, name]) => name),
    );
    const used = new RegExp(
      `(?<![\\w-])(?:${FAMILIES})-((?:${TOKENS})(?:-[a-z\\d]+)+)(?=[/\\s"'\`!])`,
      "g",
    );
    const unknown = globSync("src/**/*.svelte").flatMap((file) => {
      const source = readFileSync(file, "utf8");
      return [...source.matchAll(used)]
        .filter(
          // A component may style a class of that name itself.
          ([utility, name]) =>
            !known.has(name) && !source.includes(`.${utility} {`),
        )
        .map(([utility]) => `${file}: ${utility}`);
    });

    expect(unknown).toEqual([]);
  });
});
