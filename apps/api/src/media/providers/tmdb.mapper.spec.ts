import { toStreamingOffers } from "./tmdb.mapper";

describe("toStreamingOffers", () => {
  it("keeps what comes with a subscription, for free or with ads, per country", () => {
    const offers = toStreamingOffers({
      results: {
        FR: {
          flatrate: [{ provider_id: 8, provider_name: "Netflix" }],
          ads: [{ provider_id: 8, provider_name: "Netflix" }],
          rent: [{ provider_id: 2, provider_name: "Apple TV" }],
        },
        BE: { free: [{ provider_id: 311, provider_name: "Auvio" }] },
        DE: { buy: [{ provider_id: 3, provider_name: "Google Play" }] },
      },
    });

    expect(offers).toEqual([
      { region: "FR", providerId: 8 },
      { region: "BE", providerId: 311 },
    ]);
  });

  it("tells a response without offers from one that wasn't asked for them", () => {
    expect(toStreamingOffers({ results: {} })).toEqual([]);
    expect(toStreamingOffers(undefined)).toBeUndefined();
  });
});
