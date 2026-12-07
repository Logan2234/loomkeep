// Money of the subscriptions bilan: prices are stored in a currency's minor
// unit (cents) with their ISO 4217 code, and shown in the viewer's locale.

const EURO_REGIONS = [
  "AT",
  "BE",
  "CY",
  "DE",
  "EE",
  "ES",
  "FI",
  "FR",
  "GR",
  "HR",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MC",
  "MT",
  "NL",
  "PT",
  "SI",
  "SK",
  "SM",
  "VA",
  "AD",
];

const REGION_CURRENCY: Record<string, string> = {
  ...Object.fromEntries(EURO_REGIONS.map((region) => [region, "EUR"])),
  US: "USD",
  GB: "GBP",
  CH: "CHF",
  CA: "CAD",
  AU: "AUD",
  NZ: "NZD",
  JP: "JPY",
  KR: "KRW",
  IN: "INR",
  BR: "BRL",
  MX: "MXN",
  AR: "ARS",
  SE: "SEK",
  NO: "NOK",
  DK: "DKK",
  PL: "PLN",
  CZ: "CZK",
  HU: "HUF",
  RO: "RON",
  BG: "BGN",
  TR: "TRY",
  ZA: "ZAR",
  SG: "SGD",
  HK: "HKD",
  IL: "ILS",
  CO: "COP",
  CL: "CLP",
  PE: "PEN",
  PH: "PHP",
  ID: "IDR",
  TH: "THB",
  MY: "MYR",
  TW: "TWD",
  AE: "AED",
  SA: "SAR",
  EG: "EGP",
};

/** The currencies offered when typing a price, the region's first. */
export const CURRENCIES = [...new Set(Object.values(REGION_CURRENCY))].sort();

/** The currency of a country's offers; euros where it isn't known. */
export function regionCurrency(region: string): string {
  return REGION_CURRENCY[region] ?? "EUR";
}

/** Digits after the decimal point: 2 for EUR, 0 for JPY. */
export function minorDigits(currency: string): number {
  return (
    new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

/**
 * What the user typed ("13,49", "13.49", "13") in minor units, or null when
 * it isn't an amount.
 */
export function parseAmount(input: string, currency: string): number | null {
  const normalized = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 10 ** minorDigits(currency));
}

/** The amount as the field shows it for editing, in the locale's decimal mark. */
export function amountInput(
  amountMinor: number,
  currency: string,
  locale: string,
): string {
  const digits = minorDigits(currency);
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  }).format(amountMinor / 10 ** digits);
}

export function formatMoney(
  amountMinor: number,
  currency: string,
  locale: string,
): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(
    amountMinor / 10 ** minorDigits(currency),
  );
}

/** A month's price over the hours watched in the last 30 days; null for none. */
export function costPerHour(
  amountMinor: number,
  minutes: number,
): number | null {
  return minutes > 0 ? Math.round(amountMinor / (minutes / 60)) : null;
}

/** The monthly total of every priced service, one per currency. */
export function monthlyTotals(
  prices: ({ amountMinor: number; currency: string } | null)[],
): { amountMinor: number; currency: string }[] {
  const totals = new Map<string, number>();

  for (const price of prices) {
    if (!price) continue;
    totals.set(
      price.currency,
      (totals.get(price.currency) ?? 0) + price.amountMinor,
    );
  }

  return [...totals].map(([currency, amountMinor]) => ({
    amountMinor,
    currency,
  }));
}
