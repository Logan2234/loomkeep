import { expect, it } from "vitest";
import { ON_THEIR_PAGE, WINDOWS } from "./examples";

const SOURCES = import.meta.glob<string>("/src/**/*.svelte", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** What the others are made of. */
const BRICKS = [
  "lib/ui/Dropdown.svelte",
  "lib/ui/Modal.svelte",
  "routes/app/admin/components/OverlayShowcase.svelte",
];

// A window missing here is a window nobody looks at when the design changes.
// A new one takes an example in WINDOWS, or its page in ON_THEIR_PAGE.
it("shows every window of the app", () => {
  const opening = Object.entries(SOURCES)
    .filter(([, source]) =>
      /<(Modal|Drawer|SidePanel|LightboxFrame)\b/.test(source),
    )
    .map(([path]) => path.replace("/src/", ""));
  const shown = [
    ...Object.values(WINDOWS)
      .flat()
      .map((example) => example.path),
    ...Object.keys(ON_THEIR_PAGE),
    ...BRICKS,
  ];

  expect(shown.toSorted()).toEqual(opening.toSorted());
});
