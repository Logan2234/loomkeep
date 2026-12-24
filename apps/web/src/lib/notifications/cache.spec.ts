import type { NotificationDto } from "#lib/api/generated/contracts.js";
import { describe, expect, it } from "vitest";
import { entriesOf, mapEntries } from "./cache";

const entry = (
  id: string,
  createdAt = "2026-10-14T09:00:00",
): NotificationDto => ({
  id,
  type: "FOLLOW",
  title: "Alice",
  body: null,
  url: null,
  data: {},
  timestamp: createdAt,
  createdAt,
  readAt: null,
});

describe("mapEntries", () => {
  const read = (e: NotificationDto) => ({
    ...e,
    readAt: "2026-10-14T10:00:00Z",
  });

  it("rewrites the bell's single page", () => {
    const data = { items: [entry("a"), entry("b")], hasMore: false };

    const next = mapEntries(data, (e) => (e.id === "a" ? read(e) : null));

    expect(entriesOf(next).map((e) => [e.id, e.readAt])).toEqual([
      ["a", "2026-10-14T10:00:00Z"],
    ]);
  });

  it("rewrites every page of the history", () => {
    const data = {
      pages: [
        { items: [entry("a")], hasMore: true },
        { items: [entry("b")], hasMore: false },
      ],
      pageParams: [1, 2],
    };

    const next = mapEntries(data, (e) => (e.id === "b" ? null : e));

    expect(next).toEqual({
      pages: [
        { items: [entry("a")], hasMore: true },
        { items: [], hasMore: false },
      ],
      pageParams: [1, 2],
    });
  });

  it("leaves a query that hasn't loaded alone", () => {
    expect(mapEntries(undefined, () => null)).toBeUndefined();
  });
});
