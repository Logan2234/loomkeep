import { foundedPercent, medianResolutionHours } from "./report-figures.util";

const HOUR = 60 * 60 * 1000;

describe("medianResolutionHours", () => {
  const report = (hours: number) => ({
    createdAt: new Date("2026-07-01T00:00:00.000Z"),
    resolvedAt: new Date(
      new Date("2026-07-01T00:00:00.000Z").getTime() + hours * HOUR,
    ),
  });

  it("returns null when nothing is closed", () => {
    expect(medianResolutionHours([])).toBeNull();
  });

  it("takes the middle value on an odd sample", () => {
    expect(medianResolutionHours([report(1), report(4), report(100)])).toBe(4);
  });

  it("averages the two middle values on an even sample", () => {
    expect(
      medianResolutionHours([report(2), report(4), report(6), report(8)]),
    ).toBe(5);
  });

  it("is unmoved by a single very old report", () => {
    const fast = [report(1), report(1), report(2)];
    expect(medianResolutionHours([...fast, report(500)])).toBe(1.5);
  });

  it("rounds to one decimal", () => {
    expect(medianResolutionHours([report(1 / 3)])).toBe(0.3);
  });
});

describe("foundedPercent", () => {
  it("returns null while no report is closed", () => {
    expect(foundedPercent(0, 0)).toBeNull();
  });

  it("counts only closed reports", () => {
    expect(foundedPercent(18, 7)).toBe(72);
  });

  it("reports 100 % when nothing was dismissed", () => {
    expect(foundedPercent(3, 0)).toBe(100);
  });
});
