import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { compile } from "tailwindcss";
import { beforeAll, describe, expect, it } from "vitest";

// What is disabled answers neither the pointer nor the press. `hover:` and
// `active:` are redefined for it in app.css, which also covers `group-hover:`;
// a hover written by hand on something that can be disabled says it itself.
let css: string;

beforeAll(async () => {
  const { resolve: locate } = createRequire(import.meta.url);
  const compiler = await compile(readFileSync("src/app.css", "utf8"), {
    base: resolve("src"),
    loadStylesheet: async (id, base) => {
      const path = id.startsWith(".")
        ? resolve(base, id)
        : locate(`${id}/index.css`);
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
  css = compiler.build([
    "hover:text-fg",
    "v2:hover:bg-surface-2",
    "active:scale-95",
    "group",
    "group-hover:opacity-100",
    "group-hover/row:translate-x-1",
  ]);
});

/** The selector a utility comes out with. */
const selectorOf = (utility: string) => {
  const name = utility.replace(/[\\:/]/g, "\\$&");
  return css.split("\n").find((line) => line.includes(`.${name}`)) ?? "";
};

describe("disabled controls", () => {
  it.each([
    "hover:text-fg",
    "v2:hover:bg-surface-2",
    "active:scale-95",
    "group-hover:opacity-100",
    "group-hover/row:translate-x-1",
  ])("don't answer to %s", (utility) => {
    expect(selectorOf(utility)).toMatch(/:(hover|active)/);
    expect(selectorOf(utility)).toContain(":disabled");
  });

  it.each([".chip", ".stage-icon", ".stage-button", ".fold-row", ".ink-link"])(
    "don't answer to the hover of %s",
    (selector) => {
      const written = readFileSync("src/ui-v2.css", "utf8").replace(/\s+/g, "");
      const hovers = written
        .split(/[{}]/)
        .filter((part) => part.includes(selector) && part.includes(":hover"));

      expect(hovers.length).toBeGreaterThan(0);
      for (const hover of hovers) expect(hover).toContain(":disabled");
    },
  );
});
