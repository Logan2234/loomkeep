import type { WatchProvidersDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { featuredOffers, offerGroups } from "./watch-offers";

const provider = (id: number) => ({ id, name: `P${id}`, logoUrl: null });
const offers = (over: Partial<WatchProvidersDto>): WatchProvidersDto => ({
  region: "FR",
  flatrate: [],
  free: [],
  ads: [],
  rent: [],
  buy: [],
  link: null,
  ...over,
});
const ids = (over: Partial<WatchProvidersDto>, mine: number[] = []) =>
  featuredOffers(offerGroups(offers(over)), new Set(mine)).map(
    (offer) => offer.provider.id,
  );

describe("featuredOffers", () => {
  it("puts forward the viewer's own services", () => {
    expect(ids({ flatrate: [provider(1), provider(2)] }, [2])).toEqual([2]);
  });

  it("falls back on what a subscription covers, then on what is paid", () => {
    expect(ids({ flatrate: [provider(1)], buy: [provider(2)] })).toEqual([1]);
    expect(ids({ rent: [provider(3)], buy: [provider(3)] })).toEqual([3]);
  });

  it("gathers every way one service has the title", () => {
    const [offer] = featuredOffers(
      offerGroups(offers({ rent: [provider(3)], buy: [provider(3)] })),
      new Set(),
    );
    expect(offer).toMatchObject({
      kinds: [m.media_rent(), m.media_buy()],
      included: false,
    });
  });
});
