import { readFileSync } from "node:fs";
import { join } from "node:path";

// Every instance sends these, whoever hosts it: there is no "we" to speak for.
const FIRST_PERSON_PLURAL =
  /(?<![\p{L}-])(we|we've|our|us|nous|notre|nos|noi|nostr[oaie]|abbiamo)(?!\p{L})|contattaci|-nous\b/iu;

const FILES = [
  "copy/en.ts",
  "copy/fr.ts",
  "copy/it.ts",
  "../notifications/notification-copy.ts",
];

describe("the voice of emails and notifications", () => {
  it.each(FILES)("never says we in %s", (file) => {
    const said = readFileSync(join(__dirname, "..", file), "utf8")
      .split("\n")
      .filter((line) => !line.trim().startsWith("//"))
      .filter((line) => FIRST_PERSON_PLURAL.test(line));

    expect(said).toEqual([]);
  });
});
