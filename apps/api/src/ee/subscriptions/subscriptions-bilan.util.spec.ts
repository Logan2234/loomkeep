import { summarizeSubscriptions } from "./subscriptions-bilan.util";

const NETFLIX = 8;
const DISNEY = 337;
const PRIME = 119;

describe("summarizeSubscriptions", () => {
  const base = {
    providerIds: [DISNEY, NETFLIX],
    pile: [
      { mediaItemId: "arcane", amount: 360 },
      { mediaItemId: "dark", amount: 1200 },
      { mediaItemId: "andor", amount: 600 },
      { mediaItemId: "the-boys", amount: 900 },
      { mediaItemId: "fallout", amount: 480 },
      { mediaItemId: "severance", amount: 500 },
    ],
    offers: [
      { mediaItemId: "arcane", providerId: NETFLIX },
      { mediaItemId: "dark", providerId: NETFLIX },
      { mediaItemId: "andor", providerId: DISNEY },
      { mediaItemId: "andor", providerId: NETFLIX },
      { mediaItemId: "the-boys", providerId: PRIME },
      { mediaItemId: "fallout", providerId: PRIME },
      { mediaItemId: "stranger-things", providerId: NETFLIX },
    ],
    recentMinutes: new Map([
      ["stranger-things", 300],
      ["arcane", 40],
    ]),
    lastWatchedAt: new Map([
      [NETFLIX, new Date("2026-12-03T21:00:00Z")],
      [DISNEY, null],
    ]),
    prices: new Map([[NETFLIX, { amountMinor: 1349, currency: "EUR" }]]),
  };

  it("measures each of the user's services against the pile, most titles first", () => {
    const { services } = summarizeSubscriptions(base);

    expect(services).toEqual([
      {
        providerId: NETFLIX,
        pileTitles: 3,
        pileMinutes: 2160,
        minutesLast30Days: 340,
        lastWatchedAt: "2026-12-03T21:00:00.000Z",
        price: { amountMinor: 1349, currency: "EUR" },
      },
      {
        providerId: DISNEY,
        pileTitles: 1,
        pileMinutes: 600,
        minutesLast30Days: 0,
        lastWatchedAt: null,
        price: null,
      },
    ]);
  });

  it("points out a service the user lacks only once it serves several pile titles", () => {
    const { others } = summarizeSubscriptions(base);
    expect(others).toEqual([{ providerId: PRIME, pileTitles: 2 }]);

    const single = summarizeSubscriptions({
      ...base,
      offers: base.offers.filter((o) => o.mediaItemId !== "fallout"),
    });
    expect(single.others).toEqual([]);
  });
});
