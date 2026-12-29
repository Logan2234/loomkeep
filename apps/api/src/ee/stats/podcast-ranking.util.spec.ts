import { mainCategories, rankListens } from "./podcast-ranking.util";

describe("mainCategories", () => {
  it("puts a category's words back together, and drops the subcategories'", () => {
    expect(
      mainCategories(["Society", "Culture", "Personal", "Journals", "Tv"]),
    ).toEqual(["Society & Culture", "TV & Film"]);
  });

  it("knows a category in one word or two", () => {
    expect(mainCategories(["True Crime"])).toEqual(["True Crime"]);
    expect(mainCategories(["TrueCrime"])).toEqual(["True Crime"]);
  });
});

describe("rankListens", () => {
  const show = (label: string, seconds: number, listens: number) => ({
    label,
    seconds,
    listens,
    timedListens: listens,
  });

  it("adds shows up, by time then by episodes when none is timed", () => {
    expect(
      rankListens(
        [
          show("A", 600, 1),
          show("B", 900, 1),
          show("A", 600, 2),
          show("C", 0, 1),
          show("D", 0, 5),
        ],
        ({ label }) => [label],
      ),
    ).toEqual([
      { label: "A", durationMin: 20, episodes: 3 },
      { label: "B", durationMin: 15, episodes: 1 },
      { label: "D", durationMin: 0, episodes: 5 },
      { label: "C", durationMin: 0, episodes: 1 },
    ]);
  });
});
