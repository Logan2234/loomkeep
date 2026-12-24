import { hasTitle, parseYear } from "./import-values.util";

describe("parseYear", () => {
  it("reads a year, and nothing from an empty or malformed cell", () => {
    expect(parseYear("2001")).toBe(2001);
    expect(parseYear("")).toBeNull();
    expect(parseYear(undefined)).toBeNull();
    expect(parseYear("n/a")).toBeNull();
  });
});

describe("hasTitle", () => {
  const work = { title: "Spirited Away", originalTitle: "千と千尋の神隠し" };

  it("matches the localized or original title, whatever the case", () => {
    expect(hasTitle(work, " spirited away ")).toBe(true);
    expect(hasTitle(work, "千と千尋の神隠し")).toBe(true);
  });

  it("refuses anything fuzzier, and a missing original title", () => {
    expect(hasTitle(work, "Spirited")).toBe(false);
    expect(hasTitle({ title: "Dune", originalTitle: null }, "")).toBe(false);
  });
});
