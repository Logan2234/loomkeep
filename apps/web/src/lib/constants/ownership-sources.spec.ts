import { ownershipText } from "#lib/library/library-view.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import {
  BOOK_OWNERSHIP_STATUS_OPTIONS,
  ownershipSourceLabel,
  scannedDiscFormat,
} from "./ownership-sources";

describe("ownershipSourceLabel", () => {
  it("translates a physical format and leaves a store's name as written", () => {
    expect(ownershipSourceLabel("PAPERBACK")).toBe(
      m.ownership_format_paperback(),
    );
    expect(ownershipSourceLabel("Kindle")).toBe("Kindle");
  });

  it("reads a format in the library's ownership column", () => {
    expect(
      ownershipText(BOOK_OWNERSHIP_STATUS_OPTIONS, "PHYSICAL", "HARDCOVER"),
    ).toBe(`${m.ownership_physical()} · ${m.ownership_format_hardcover()}`);
  });
});

describe("scannedDiscFormat (MUS-70)", () => {
  it("keeps a disc format the music library knows, and nothing else", () => {
    expect(scannedDiscFormat("VINYL")).toBe("VINYL");
    expect(scannedDiscFormat("Spotify")).toBeNull();
    expect(scannedDiscFormat("<anything>")).toBeNull();
    expect(scannedDiscFormat(null)).toBeNull();
  });
});
