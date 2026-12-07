import type {
  OtherServiceResponseDto,
  SubscribedServiceResponseDto,
} from "./dto/subscriptions-bilan-response.dto";

/** A service a pile title, or a recent viewing, is offered on. */
export interface TitleOffer {
  mediaItemId: string;
  providerId: number;
}

export interface BilanInput {
  /** The user's services, in the order they picked them. */
  providerIds: number[];
  pile: { mediaItemId: string; amount: number }[];
  /** Offers, in the user's country, of the pile's and the recent viewings' titles. */
  offers: TitleOffer[];
  /** Minutes watched per title over the last 30 days. */
  recentMinutes: Map<string, number>;
  lastWatchedAt: Map<number, Date | null>;
  prices: Map<number, { amountMinor: number; currency: string }>;
}

/** Below that, a service the user lacks isn't worth pointing out. */
const OTHER_MIN_TITLES = 2;

/**
 * Splits the pile and the last 30 days' viewings by service. A title several
 * services include counts for each: the bilan answers "what does this one
 * give me", not "where did I watch it", which no source says.
 */
export function summarizeSubscriptions(input: BilanInput): {
  services: SubscribedServiceResponseDto[];
  others: OtherServiceResponseDto[];
} {
  const providersOf = new Map<string, Set<number>>();

  for (const { mediaItemId, providerId } of input.offers) {
    const set = providersOf.get(mediaItemId) ?? new Set<number>();
    set.add(providerId);
    providersOf.set(mediaItemId, set);
  }

  const pileTitles = new Map<number, number>();
  const pileMinutes = new Map<number, number>();

  for (const { mediaItemId, amount } of input.pile) {
    for (const providerId of providersOf.get(mediaItemId) ?? []) {
      pileTitles.set(providerId, (pileTitles.get(providerId) ?? 0) + 1);
      pileMinutes.set(providerId, (pileMinutes.get(providerId) ?? 0) + amount);
    }
  }

  const recent = new Map<number, number>();

  for (const [mediaItemId, minutes] of input.recentMinutes) {
    for (const providerId of providersOf.get(mediaItemId) ?? []) {
      recent.set(providerId, (recent.get(providerId) ?? 0) + minutes);
    }
  }

  const mine = new Set(input.providerIds);
  const byTitles = (a: { pileTitles: number }, b: { pileTitles: number }) =>
    b.pileTitles - a.pileTitles;

  return {
    services: input.providerIds
      .map((providerId) => ({
        providerId,
        pileTitles: pileTitles.get(providerId) ?? 0,
        pileMinutes: pileMinutes.get(providerId) ?? 0,
        minutesLast30Days: recent.get(providerId) ?? 0,
        lastWatchedAt:
          input.lastWatchedAt.get(providerId)?.toISOString() ?? null,
        price: input.prices.get(providerId) ?? null,
      }))
      .sort(byTitles),
    others: [...pileTitles]
      .filter(([id, count]) => !mine.has(id) && count >= OTHER_MIN_TITLES)
      .map(([providerId, count]) => ({ providerId, pileTitles: count }))
      .sort(byTitles),
  };
}
