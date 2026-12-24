import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// A `|global` exit also plays when the whole page goes, and Svelte keeps that
// page until it ends: for a moment the next one shows underneath. Drop
// `|global` from `out:` and `transition:`: without it, the exit still plays
// when the element's own {#if} or {#each} removes it.
//
// Not concerned: the app's frame, which no navigation removes, and the two
// windows below, whose exit starts from a parent's {#if} and which close
// before what they link to opens.
const WINDOWS = ["lib/ui/Modal.svelte", "lib/ui/SidePanel.svelte"];
const FRAME = "lib/shell/";

const SRC = new URL("../", import.meta.url);

it("lets no element hold back a page being left", () => {
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter(
      (file) =>
        file.endsWith(".svelte") &&
        !file.startsWith(FRAME) &&
        !WINDOWS.includes(file),
    );

  expect(files.length).toBeGreaterThan(0);
  expect(
    files.filter((file) =>
      /\b(out|transition):\w+\|global/.test(
        readFileSync(new URL(encodeURI(file), SRC), "utf8"),
      ),
    ),
  ).toEqual([]);
});
