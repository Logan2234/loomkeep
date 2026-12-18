import type { TrackCreditDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { describe, expect, it } from "vitest";
import { creditSections } from "./track-credits";

const artist = (id: string) => ({
  source: "musicbrainz" as const,
  id,
  name: `Artist ${id}`,
});

const credit = (
  role: TrackCreditDto["role"],
  detail: string | null,
  ...ids: string[]
): TrackCreditDto => ({ role, detail, artists: ids.map(artist) });

describe("creditSections", () => {
  it("groups roles into sections, in section order, leaving empty ones out", () => {
    const sections = creditSections([
      credit("MIX", null, "m"),
      credit("INSTRUMENT", "drums (drum set)", "d"),
      credit("CO_PRODUCER", null, "c"),
      credit("PRODUCER", null, "p"),
    ]);

    expect(sections).toEqual([
      {
        title: m.music_credits_production(),
        rows: [
          { label: m.music_credit_producer(), artists: [artist("p")] },
          { label: m.music_credit_co_producer(), artists: [artist("c")] },
        ],
      },
      {
        title: m.music_credits_musicians(),
        rows: [{ label: m.music_instrument_drums(), artists: [artist("d")] }],
      },
      {
        title: m.music_credits_engineering(),
        rows: [{ label: m.music_credit_mix(), artists: [artist("m")] }],
      },
    ]);
  });

  it("names an instrument it can't translate as MusicBrainz does", () => {
    const [section] = creditSections([
      credit("INSTRUMENT", "ondes Martenot", "t"),
    ]);

    expect(section.rows[0].label).toBe("Ondes Martenot");
  });

  it("merges credits that read the same, each artist once", () => {
    const [section] = creditSections([
      credit("VOCALS", null, "a"),
      credit("VOCALS", "choir vocals", "a", "b"),
      credit("VOCALS", "lead vocals", "c"),
    ]);

    expect(section.rows).toEqual([
      { label: m.music_credit_vocals(), artists: [artist("a"), artist("b")] },
      { label: m.music_credit_lead_vocals(), artists: [artist("c")] },
    ]);
  });
});
