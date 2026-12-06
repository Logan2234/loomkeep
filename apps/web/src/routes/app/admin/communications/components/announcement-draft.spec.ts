import { describe, expect, it } from "vitest";
import {
  draftFrom,
  draftToRequest,
  emptyDraft,
  isDraftPublishable,
} from "./announcement-draft";

const maintenance = {
  ...emptyDraft(),
  maintenanceStart: "2026-12-10T01:00",
  maintenanceEnd: "2026-12-10T03:00",
};

describe("announcement draft", () => {
  it("round-trips the device's local times through the API's ISO dates", () => {
    const request = draftToRequest({
      ...maintenance,
      endsAt: "2026-12-11T00:00",
    });
    const back = draftFrom({ ...request, updatedAt: "2026-12-06T00:00:00Z" });

    expect(back.maintenanceStart).toBe("2026-12-10T01:00");
    expect(back.maintenanceEnd).toBe("2026-12-10T03:00");
    expect(back.endsAt).toBe("2026-12-11T00:00");
    expect(back.startsAt).toBe("");
  });

  it("sends an empty link and empty dates as null", () => {
    expect(draftToRequest(maintenance)).toMatchObject({
      startsAt: null,
      endsAt: null,
      href: null,
    });
  });
});

describe("isDraftPublishable", () => {
  it("needs a maintenance window that ends after it starts", () => {
    expect(isDraftPublishable(maintenance)).toBe(true);
    expect(isDraftPublishable(emptyDraft())).toBe(false);
    expect(
      isDraftPublishable({
        ...maintenance,
        maintenanceEnd: "2026-12-10T00:00",
      }),
    ).toBe(false);
  });

  it("needs a custom banner to say something, in any language", () => {
    const custom = { ...emptyDraft(), template: "custom" as const };

    expect(isDraftPublishable(custom)).toBe(false);
    expect(
      isDraftPublishable({ ...custom, texts: { ...custom.texts, fr: " " } }),
    ).toBe(false);
    expect(
      isDraftPublishable({
        ...custom,
        texts: { ...custom.texts, fr: "Salut" },
      }),
    ).toBe(true);
  });

  it("refuses a display window that ends before it starts, and an unsafe link", () => {
    const degraded = { ...emptyDraft(), template: "degraded_service" as const };

    expect(isDraftPublishable(degraded)).toBe(true);
    expect(
      isDraftPublishable({
        ...degraded,
        startsAt: "2026-12-10T00:00",
        endsAt: "2026-12-09T00:00",
      }),
    ).toBe(false);
    expect(
      isDraftPublishable({ ...degraded, href: "javascript:alert(1)" }),
    ).toBe(false);
  });
});
