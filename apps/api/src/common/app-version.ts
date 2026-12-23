import { readFile } from "node:fs/promises";
import { join } from "node:path";

let version: string | null = null;

/** The running version, from the API's own package.json: read once. */
export async function appVersion(): Promise<string> {
  if (version === null) {
    // Relative to this file, not to the working directory, which depends on
    // how the process was launched.
    const raw = await readFile(join(__dirname, "../../package.json"), "utf-8");
    version = (JSON.parse(raw) as { version: string }).version;
  }

  return version;
}
