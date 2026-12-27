import { expect, it } from "vitest";
import { contentsOf } from "./contents";

it("reads a page's sections and gives each title an address", () => {
  const root = document.createElement("div");
  root.innerHTML =
    '<h1>Conditions</h1><h2>4. Compte\n  et sécurité</h2><h2 id="moderation">9. Signalement</h2>';

  expect(contentsOf(root)).toEqual([
    { id: "4-compte-et-securite", title: "4. Compte et sécurité" },
    { id: "moderation", title: "9. Signalement" },
  ]);
  expect(root.querySelector("h2")?.id).toBe("4-compte-et-securite");
});
