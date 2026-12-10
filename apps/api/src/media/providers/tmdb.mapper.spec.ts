import {
  toCompanyMatch,
  toPersonMatch,
  toStreamingOffers,
} from "./tmdb.mapper";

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

describe("toPersonMatch", () => {
  it("keeps a person's trade and two titles they're known for", () => {
    expect(
      toPersonMatch({
        id: 137427,
        name: "Denis Villeneuve",
        profile_path: "/dv.jpg",
        known_for_department: "Directing",
        popularity: 5.7,
        known_for: [
          { title: "Premier Contact" },
          { name: "Une série" },
          { title: "Dune" },
        ],
      }),
    ).toEqual({
      id: "137427",
      name: "Denis Villeneuve",
      photoUrl: "https://image.tmdb.org/t/p/w185/dv.jpg",
      role: "DIRECTING",
      knownFor: ["Premier Contact", "Une série"],
      popularity: 5.7,
    });
  });

  it("files a trade it doesn't list as crew", () => {
    expect(
      toPersonMatch({
        id: 1,
        name: "X",
        known_for_department: "Visual Effects",
      }).role,
    ).toBe("CREW");
  });
});

describe("toCompanyMatch", () => {
  it("keeps a company's logo and country", () => {
    expect(
      toCompanyMatch({
        id: 3,
        name: "Pixar",
        logo_path: "/p.png",
        origin_country: "US",
      }),
    ).toEqual({
      id: "3",
      name: "Pixar",
      logoUrl: "https://image.tmdb.org/t/p/w92/p.png",
      country: "US",
    });
    expect(
      toCompanyMatch({ id: 9, name: "A", origin_country: "" }).country,
    ).toBeNull();
  });
});
