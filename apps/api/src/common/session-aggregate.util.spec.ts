import { bookSessionAggregate } from "./session-aggregate.util";

describe("bookSessionAggregate", () => {
  it("advances quantity sessions from the persisted baseline", () => {
    expect(
      bookSessionAggregate(120, 544, [
        { pagesRead: 20, startPage: null, endPage: null },
        { pagesRead: 15, startPage: null, endPage: null },
      ]),
    ).toEqual({
      currentPage: 155,
      completionSuggested: false,
    });
  });

  it("counts reread ranges but never moves progress backwards", () => {
    expect(
      bookSessionAggregate(300, 544, [
        { pagesRead: 40, startPage: 80, endPage: 120 },
      ]),
    ).toEqual({
      currentPage: 300,
      completionSuggested: false,
    });
  });

  it("continues from an attained range when quantity mode is used next", () => {
    expect(
      bookSessionAggregate(0, 544, [
        { pagesRead: 100, startPage: 0, endPage: 100 },
        { pagesRead: 20, startPage: null, endPage: null },
      ]),
    ).toEqual({
      currentPage: 120,
      completionSuggested: false,
    });
  });

  it("caps progress at the persisted edition page count and suggests completion", () => {
    expect(
      bookSessionAggregate(520, 544, [
        { pagesRead: 30, startPage: null, endPage: null },
      ]),
    ).toEqual({
      currentPage: 544,
      completionSuggested: true,
    });
  });
});
