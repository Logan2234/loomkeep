// Writes the third-party notices a Docker image ships with (audit
// 2026-11-17, LEG-12): every package the image carries, its license, and
// the license text the package ships. MIT, BSD, Apache and OFL all ask that
// this text go with each copy of the software.
//
//   node scripts/third-party-notices.mjs <pnpm filter> [--prod] > NOTICES.txt
//
// The web app passes no `--prod`: its bundle carries code from its
// devDependencies (Svelte, SvelteKit, Paraglide's runtime…), so the list
// is a superset of what the browser receives, build tools included.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.|-|_|$)/i;

/** The license files at the root of a package, in a stable order. */
export function licenseTexts(dir) {
  try {
    return readdirSync(dir)
      .filter((file) => LICENSE_FILE.test(file))
      .sort()
      .map((file) => readFileSync(join(dir, file), "utf8").trim());
  } catch {
    return [];
  }
}

/** `byLicense` is `pnpm licenses list --json`, grouped by license. */
export function renderNotices(byLicense, readTexts = licenseTexts) {
  const packages = Object.values(byLicense)
    .flat()
    .flatMap((pkg) =>
      pkg.versions.map((version, i) => ({
        name: pkg.name,
        version,
        license: pkg.license,
        homepage: pkg.homepage,
        path: pkg.paths[i] ?? pkg.paths[0],
      })),
    )
    .filter((pkg) => !pkg.name.startsWith("@loomkeep/"))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "en") ||
        a.version.localeCompare(b.version, "en", { numeric: true }),
    );

  const sections = packages.map((pkg) => {
    const texts = readTexts(pkg.path);
    return [
      "=".repeat(72),
      `${pkg.name}@${pkg.version} — ${pkg.license}`,
      ...(pkg.homepage ? [pkg.homepage] : []),
      "",
      texts.length > 0
        ? texts.join("\n\n")
        : `(No license file in the package. License: ${pkg.license})`,
    ].join("\n");
  });

  return [
    "Third-party software notices",
    "",
    "Loomkeep is built with the open-source packages below. Each one is",
    "listed with its license and the license text it ships.",
    "",
    ...sections,
    "",
  ].join("\n");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [filter, ...flags] = process.argv.slice(2);

  if (!filter) {
    console.error("Usage: third-party-notices.mjs <pnpm filter> [--prod]");
    process.exit(1);
  }

  const json = execFileSync(
    "pnpm",
    ["licenses", "list", "--json", "--filter", filter, ...flags],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      shell: process.platform === "win32",
    },
  );
  process.stdout.write(renderNotices(JSON.parse(json)));
}
