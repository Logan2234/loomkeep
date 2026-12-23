import { describe, expect, it } from "vitest";
import {
  libraryFilterQuery,
  libraryPageQuery,
  limitParam,
  pageParam,
} from "./query-params";

describe("pagination query parameters", () => {
  it("omits the default page and absent values", () => {
    expect(pageParam(undefined)).toBeUndefined();
    expect(pageParam(0)).toBeUndefined();
    expect(pageParam(1)).toBeUndefined();
    expect(pageParam(2)).toBe("2");
  });

  it("keeps the existing truthy-limit serialization", () => {
    expect(limitParam(undefined)).toBeUndefined();
    expect(limitParam(0)).toBeUndefined();
    expect(limitParam(20)).toBe("20");
  });
});

describe("library query parameters", () => {
  it("sends the filters a library and its pile share", () => {
    expect(
      libraryFilterQuery({
        query: "dune",
        favorite: true,
        loan: "LENT",
        statuses: ["READING"],
      }),
    ).toMatchObject({
      q: "dune",
      favorite: "true",
      loan: "LENT",
      status: ["READING"],
    });
    expect(libraryFilterQuery({ favorite: false }).favorite).toBeUndefined();
  });

  it("sends the order, and the page past the first", () => {
    expect(libraryPageQuery({ sort: "title", order: "asc", page: 2 })).toEqual({
      sort: "title",
      order: "asc",
      page: "2",
    });
    expect(libraryPageQuery({ page: 1 }).page).toBeUndefined();
  });
});
