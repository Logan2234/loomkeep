import { mainCategories } from "./podcast-categories.util";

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
