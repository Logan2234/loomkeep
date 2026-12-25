import { expect, it } from "vitest";
import { filterNewsletterSends } from "./newsletter-filters";

it("finds a send by its title, accents aside", () => {
  const sends = [{ title: "Été 1.10" }, { title: "Version 1.9" }];

  expect(filterNewsletterSends(sends, "ete")).toEqual([sends[0]]);
  expect(filterNewsletterSends(sends, "")).toEqual(sends);
  expect(filterNewsletterSends(sends, "hiver")).toEqual([]);
});
