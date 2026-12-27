import { describe, expect, it } from "vitest";
import { appsFor, RIVALS, type Salle, SALLES } from "./landing-content";

const names = (picked: Salle[]) =>
  appsFor(picked, RIVALS).apps.map((app) => app.name);

describe("apps needed to cover a selection", () => {
  it("needs none for nothing, one for a single domain", () => {
    expect(names([])).toEqual([]);
    expect(names(["books"])).toEqual(["Goodreads"]);
  });

  it("covers every domain Loomkeep has or plans", () => {
    const every = SALLES.map((salle) => salle.id);

    expect(appsFor(every, RIVALS).uncovered).toEqual([]);
  });

  it("leaves out what is closed or needs a server", () => {
    const every = names(SALLES.map((salle) => salle.id));

    expect(every).not.toContain("Ryot");
    expect(every).not.toContain("TV Time");
  });
});
