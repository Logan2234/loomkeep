import type {
  WatchProviderDto,
  WatchProvidersDto,
} from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";

export interface OfferGroup {
  label: string;
  /** Comes with a subscription, or free. */
  included: boolean;
  list: WatchProviderDto[];
}

/** The ways to watch a title, the ones without anything to pay first. */
export function offerGroups(offers: WatchProvidersDto): OfferGroup[] {
  return [
    { label: m.media_streaming(), included: true, list: offers.flatrate },
    { label: m.media_free(), included: true, list: offers.free },
    { label: m.media_with_ads(), included: true, list: offers.ads },
    { label: m.media_rent(), included: false, list: offers.rent },
    { label: m.media_buy(), included: false, list: offers.buy },
  ].filter((group) => group.list.length > 0);
}

export interface FeaturedOffer {
  provider: WatchProviderDto;
  /** Every way this service has it: "Streaming", "Buy". */
  kinds: string[];
  included: boolean;
}

/**
 * The offers worth showing first: the viewer's services; without any, what
 * comes with a subscription or for free; and only then what has to be paid.
 */
export function featuredOffers(
  groups: OfferGroup[],
  mine: ReadonlySet<number>,
): FeaturedOffer[] {
  const byId = new Map<number, FeaturedOffer>();

  for (const group of groups) {
    for (const provider of group.list) {
      const known = byId.get(provider.id);

      if (known) {
        known.kinds.push(group.label);
        known.included ||= group.included;
      } else {
        byId.set(provider.id, {
          provider,
          kinds: [group.label],
          included: group.included,
        });
      }
    }
  }

  const all = [...byId.values()];
  const own = all.filter(({ provider }) => mine.has(provider.id));
  if (own.length > 0) return own;
  const included = all.filter((offer) => offer.included);
  return included.length > 0 ? included : all;
}
