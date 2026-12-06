import { summarizeSurvey } from "./self-host-survey.util";

const row = (over = {}) => ({
  day: new Date("2026-12-05T00:00:00.000Z"),
  audience: null,
  hosting: null,
  source: null,
  reasons: [] as string[],
  media: [] as string[],
  previousTools: [] as string[],
  missing: null as string | null,
  version: "1.17.0",
  locale: null,
  ...over,
});

describe("summarizeSurvey", () => {
  it("counts each choice, most chosen first, and each box of a multiple choice", () => {
    const summary = summarizeSurvey(
      [
        row({ audience: "FAMILY", reasons: ["PRIVACY", "FREE"] }),
        row({ audience: "FAMILY", reasons: ["PRIVACY"] }),
        row({ audience: "SELF", reasons: [] }),
      ],
      [],
    );

    expect(summary.total).toBe(3);
    expect(summary.audience).toEqual([
      { value: "FAMILY", count: 2 },
      { value: "SELF", count: 1 },
    ]);
    expect(summary.reasons).toEqual([
      { value: "PRIVACY", count: 2 },
      { value: "FREE", count: 1 },
    ]);
  });

  it("leaves a question nobody answered out", () => {
    expect(summarizeSurvey([row()], []).hosting).toEqual([]);
  });

  it("lists what is missing, newest first, without the blanks", () => {
    const summary = summarizeSurvey(
      [
        row({ day: new Date("2026-12-01"), missing: "OIDC" }),
        row({ day: new Date("2026-12-03"), missing: null }),
        row({ day: new Date("2026-12-04"), missing: "Plex sync" }),
      ],
      [],
    );

    expect(summary.missing).toEqual([
      { day: "2026-12-04", text: "Plex sync", version: "1.17.0" },
      { day: "2026-12-01", text: "OIDC", version: "1.17.0" },
    ]);
  });

  it("caps the free texts at 30 and the addresses at 50", () => {
    const rows = Array.from({ length: 40 }, (_, i) =>
      row({ missing: `n${i}` }),
    );
    const contacts = Array.from({ length: 60 }, (_, i) => ({
      day: new Date("2026-12-05"),
      email: `a${i}@b.fr`,
    }));

    const summary = summarizeSurvey(rows, contacts);

    expect(summary.missing).toHaveLength(30);
    expect(summary.contacts).toHaveLength(50);
  });
});
