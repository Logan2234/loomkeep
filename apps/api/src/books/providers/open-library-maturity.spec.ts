import { isAdultBySubjects } from "./open-library-maturity";

describe("isAdultBySubjects", () => {
  it.each([
    ["Erotic fiction"],
    ["Fiction, erotica, general"],
    ["FICTION / Romance / Erotica"],
    ["LGBTQ erotica"],
    ["Roman érotique"],
    ["Littérature érotique"],
    ["Érotisme"],
    ["Erotik (Motiv)"],
    ["Literatura erótica"],
    ["Pornography"],
    ["BDSM"],
    ["Sadomasoquismo"],
    ["Sexual dominance and submission, fiction"],
    ["Bondage (Sexual behavior)"],
    ["Hentai"],
  ])("reads %s as adult", (subject) => {
    expect(isAdultBySubjects(["Fiction", subject])).toBe(true);
  });

  it.each([
    ["Sex"],
    ["Sexuality"],
    ["Sexual behavior"],
    ["Sex education"],
    ["Adult"],
    ["Fiction - Adult"],
    ["New adult"],
    ["Romance - Adult"],
    ["Adultery"],
    ["Sex addiction"],
  ])("leaves %s alone: it names many books that aren't", (subject) => {
    expect(isAdultBySubjects(["Fiction", subject])).toBe(false);
  });

  it("doesn't count an art book's subjects on their own", () => {
    expect(isAdultBySubjects(["Erotic art", "Erotic drawing", "Picasso"])).toBe(
      false,
    );
    expect(isAdultBySubjects(["Erotic art", "Erotic literature"])).toBe(true);
  });

  it("is false without any subject", () => {
    expect(isAdultBySubjects(undefined)).toBe(false);
    expect(isAdultBySubjects([])).toBe(false);
  });
});
