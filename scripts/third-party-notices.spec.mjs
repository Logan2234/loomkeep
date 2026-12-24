import assert from "node:assert/strict";
import { test } from "node:test";
import { renderNotices } from "./third-party-notices.mjs";

const byLicense = {
  MIT: [
    {
      name: "zod",
      versions: ["3.0.0"],
      paths: ["/nm/zod"],
      license: "MIT",
      homepage: "https://zod.dev",
    },
    {
      name: "@loomkeep/shared",
      versions: ["1.0.0"],
      paths: ["/packages/shared"],
      license: "AGPL-3.0",
    },
  ],
  "OFL-1.1": [
    {
      name: "@fontsource/space-mono",
      versions: ["5.0.0", "5.1.0"],
      paths: ["/nm/space-mono-5.0", "/nm/space-mono-5.1"],
      license: "OFL-1.1",
    },
  ],
};

const texts = {
  "/nm/zod": ["MIT License\n\nCopyright (c) Colin McDonnell"],
  "/nm/space-mono-5.0": ["SIL Open Font License 1.1"],
};

test("lists every third-party package with its license text, ours left out", () => {
  const notices = renderNotices(byLicense, (dir) => texts[dir] ?? []);

  assert.ok(!notices.includes("@loomkeep/shared"));
  const zod = notices.indexOf("zod@3.0.0 — MIT");
  const mono = notices.indexOf("@fontsource/space-mono@5.0.0 — OFL-1.1");
  assert.ok(mono !== -1 && zod > mono, "sorted by name");
  assert.ok(notices.includes("Copyright (c) Colin McDonnell"));
  // The homepage sits on its own line, right under the package.
  assert.match(notices, /^zod@3\.0\.0 — MIT\nhttps:\/\/zod\.dev\n/m);
  assert.ok(notices.includes("SIL Open Font License 1.1"));
});

test("names the license of a package that ships no license file", () => {
  const notices = renderNotices(byLicense, (dir) => texts[dir] ?? []);

  assert.match(
    notices,
    /@fontsource\/space-mono@5\.1\.0 — OFL-1\.1\n\n\(No license file in the package\. License: OFL-1\.1\)/,
  );
});
