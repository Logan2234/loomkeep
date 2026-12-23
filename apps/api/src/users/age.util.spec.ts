import { filterAdultContent } from "./age.util";

describe("filterAdultContent", () => {
  const items = [
    { id: 1, isAdult: false },
    { id: 2, isAdult: true },
  ];

  it("keeps everything when allowed", () => {
    expect(filterAdultContent(items, true)).toEqual(items);
  });

  it("strips adult items when not allowed", () => {
    expect(filterAdultContent(items, false)).toEqual([
      { id: 1, isAdult: false },
    ]);
  });
});
