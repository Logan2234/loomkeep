import { formatNumber } from "#lib/ui/format.js";

/**
 * A provider's score as the API writes it ("8.1/10 (1234)", "88% (2.3k)"),
 * for a chip that names its source: a mark out of 10 or 100 says itself, only
 * a rarer scale (Open Library's 5) is worth spelling out.
 */
export function chipScore(raw: string): {
  value: string;
  outOf: number | null;
  votes: string | null;
} {
  const [, number, scale, votes] =
    /^([\d.,]+)\s*(%|\/\s*\d+)?\s*(?:\(([^)]*)\))?$/.exec(raw.trim()) ?? [];
  if (!number) return { value: raw, outOf: null, votes: null };

  const max = scale?.startsWith("/") ? Number(scale.slice(1)) : null;
  const value = Number(number.replace(",", "."));
  return {
    value: `${formatNumber(value, { minimumFractionDigits: /[.,]/.test(number) ? 1 : 0 })}${scale === "%" ? " %" : ""}`,
    outOf: max !== null && max < 10 ? max : null,
    votes: votes || null,
  };
}
