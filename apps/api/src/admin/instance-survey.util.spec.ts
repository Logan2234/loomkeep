import { cleanAnswers, hasAnswer, surveyState } from "./instance-survey.util";

const DAY_MS = 24 * 60 * 60 * 1000;
const INSTALLED = new Date("2026-12-01T10:00:00.000Z");
const row = (over: Partial<Parameters<typeof surveyState>[0]> = {}) => ({
  createdAt: INSTALLED,
  shownAt: null,
  dismissedAt: null,
  answeredAt: null,
  ...over,
});
const after = (days: number) => new Date(INSTALLED.getTime() + days * DAY_MS);

describe("surveyState", () => {
  it("waits three days before offering the dialog", () => {
    expect(surveyState(row(), after(2.9))).toBe("none");
    expect(surveyState(row(), after(3))).toBe("modal");
  });

  it("turns the dialog into a row once it was shown", () => {
    expect(surveyState(row({ shownAt: after(3) }), after(10))).toBe("row");
  });

  it("keeps a quiet link for whoever asked not to be offered it again", () => {
    const dismissed = row({ shownAt: after(3), dismissedAt: after(3) });

    expect(surveyState(dismissed, after(30))).toBe("link");
  });

  it("offers nothing once answered, whatever else was done", () => {
    const answered = row({
      shownAt: after(3),
      dismissedAt: after(4),
      answeredAt: after(5),
    });

    expect(surveyState(answered, after(60))).toBe("none");
  });
});

describe("cleanAnswers", () => {
  it("trims the text and normalizes the address", () => {
    expect(
      cleanAnswers({ missing: "  Plex sync ", email: " Camille@Example.org " }),
    ).toMatchObject({ missing: "Plex sync", email: "camille@example.org" });
  });

  it("drops what is blank", () => {
    expect(cleanAnswers({ missing: "   ", email: " " })).toMatchObject({
      missing: undefined,
      email: undefined,
    });
  });
});

describe("hasAnswer", () => {
  it("counts a choice, a list or the free text", () => {
    expect(hasAnswer({ audience: "FAMILY" })).toBe(true);
    expect(hasAnswer({ reasons: ["PRIVACY"] })).toBe(true);
    expect(hasAnswer({ missing: "OIDC" })).toBe(true);
  });

  it("takes an address alone, or empty lists, for no answer", () => {
    expect(hasAnswer({ email: "a@b.fr" })).toBe(false);
    expect(hasAnswer({ reasons: [], media: [], previousTools: [] })).toBe(
      false,
    );
    expect(hasAnswer({})).toBe(false);
  });
});
