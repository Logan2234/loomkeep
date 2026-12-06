import { describe, expect, it } from "vitest";
import {
  customText,
  isNewsBannerLive,
  newsBannerFitsPage,
} from "./news-banner";

describe("custom banners", () => {
  const text = { fr: "Bonjour", en: "Hello", de: "Hallo" };

  it("speaks the reader's language when it's there", () => {
    expect(customText(text, "fr")).toBe("Bonjour");
  });

  it("falls back to English, then to the first language given", () => {
    expect(customText(text, "es")).toBe("Hello");
    expect(customText({ de: "Hallo", it: "Ciao" }, "fr")).toBe("Hallo");
  });
});

describe("isNewsBannerLive", () => {
  const window = {
    startsAt: "2026-10-01T00:00:00Z",
    endsAt: "2026-10-04T05:00:00Z",
  };

  it("waits for its start, and stops at its end", () => {
    expect(isNewsBannerLive(window, new Date("2026-09-30T23:59:59Z"))).toBe(
      false,
    );
    expect(isNewsBannerLive(window, new Date("2026-10-02T12:00:00Z"))).toBe(
      true,
    );
    expect(isNewsBannerLive(window, new Date("2026-10-04T05:00:00Z"))).toBe(
      false,
    );
  });

  it("is always live without a window", () => {
    expect(
      isNewsBannerLive(
        { startsAt: null, endsAt: null },
        new Date("2030-01-01T00:00:00Z"),
      ),
    ).toBe(true);
  });
});

describe("newsBannerFitsPage", () => {
  const at = (placement: "app" | "public" | "all") => ({ placement });

  it("keeps an app banner inside /app", () => {
    expect(newsBannerFitsPage(at("app"), "/app")).toBe(true);
    expect(newsBannerFitsPage(at("app"), "/app/feed")).toBe(true);
    expect(newsBannerFitsPage(at("app"), "/")).toBe(false);
    // Not fooled by a public path that merely starts with the letters.
    expect(newsBannerFitsPage(at("app"), "/apply")).toBe(false);
  });

  it("keeps a public banner outside /app", () => {
    expect(newsBannerFitsPage(at("public"), "/")).toBe(true);
    expect(newsBannerFitsPage(at("public"), "/legal/privacy")).toBe(true);
    expect(newsBannerFitsPage(at("public"), "/app/feed")).toBe(false);
  });

  it("shows an 'all' banner everywhere", () => {
    expect(newsBannerFitsPage(at("all"), "/")).toBe(true);
    expect(newsBannerFitsPage(at("all"), "/app")).toBe(true);
  });
});
