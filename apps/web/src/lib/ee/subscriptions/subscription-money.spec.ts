import { describe, expect, it } from "vitest";
import {
  amountInput,
  costPerHour,
  formatMoney,
  monthlyTotals,
  parseAmount,
  regionCurrency,
} from "./subscription-money";

describe("subscription money", () => {
  it("reads a price typed with either decimal mark, in the currency's minor unit", () => {
    expect(parseAmount("13,49", "EUR")).toBe(1349);
    expect(parseAmount(" 13.5 ", "EUR")).toBe(1350);
    expect(parseAmount("990", "JPY")).toBe(990);
    expect(parseAmount("abc", "EUR")).toBeNull();
    expect(parseAmount("-3", "EUR")).toBeNull();
  });

  it("shows it back in the viewer's locale", () => {
    expect(amountInput(1349, "EUR", "fr")).toBe("13,49");
    expect(formatMoney(1349, "EUR", "en")).toBe("€13.49");
  });

  it("prices an hour from the last 30 days, and nothing when nothing was watched", () => {
    expect(costPerHour(1349, 22 * 60)).toBe(61);
    expect(costPerHour(999, 0)).toBeNull();
  });

  it("adds up the month per currency", () => {
    expect(
      monthlyTotals([
        { amountMinor: 1349, currency: "EUR" },
        null,
        { amountMinor: 999, currency: "EUR" },
        { amountMinor: 1099, currency: "USD" },
      ]),
    ).toEqual([
      { amountMinor: 2348, currency: "EUR" },
      { amountMinor: 1099, currency: "USD" },
    ]);
  });

  it("guesses the currency from the country of the offers", () => {
    expect(regionCurrency("BE")).toBe("EUR");
    expect(regionCurrency("GB")).toBe("GBP");
    expect(regionCurrency("ZZ")).toBe("EUR");
  });
});
