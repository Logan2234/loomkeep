import { m } from "#lib/paraglide/messages.js";
import { formatHours, formatRegion } from "#lib/ui/format.js";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import CountryMap from "./CountryMap.svelte";

const COUNTRIES = [
  { country: "US", titles: 12, minutes: 900 },
  { country: "KR", titles: 3, minutes: 1500 },
  // Too small to draw at this scale: it still has its line.
  { country: "SG", titles: 1, minutes: 95 },
];

describe("the map of countries of origin", () => {
  it("ranks every country by titles, those too small to draw included", async () => {
    const { container } = render(CountryMap, { countries: COUNTRIES });

    const labels = screen
      .getAllByRole("listitem")
      .map((item) => item.textContent ?? "");
    expect(labels[0]).toContain(formatRegion("US"));
    expect(labels[2]).toContain(formatRegion("SG"));
    expect(
      screen.getByText(m.stats_video_country_titles_many({ count: 12 })),
    ).toBeTruthy();

    await waitFor(() =>
      expect(container.querySelector("svg path")).toBeTruthy(),
    );
  });

  it("ranks by watch time once switched to time", async () => {
    render(CountryMap, { countries: COUNTRIES, metric: "minutes" });

    const first = screen.getAllByRole("listitem")[0].textContent ?? "";
    expect(first).toContain(formatRegion("KR"));
    expect(first).toContain(formatHours(1500));
  });

  it("reads out the hovered country, and only while it is hovered", async () => {
    const { container } = render(CountryMap, { countries: COUNTRIES });
    const korea = await waitFor(() => {
      const path = container.querySelector('path[data-code="KR"]');
      expect(path).toBeTruthy();
      return path!;
    });
    const readout = () => container.querySelector("p.text-dim")?.textContent;

    await fireEvent.pointerOver(korea);
    expect(readout()).toContain(formatRegion("KR"));

    await fireEvent.pointerOver(container.querySelector("svg")!);
    expect(readout()).toContain(m.stats_video_countries_hint());
  });

  it("keeps a tapped country once the finger lifts", async () => {
    const { container } = render(CountryMap, { countries: COUNTRIES });
    const korea = await waitFor(() => {
      const path = container.querySelector('path[data-code="KR"]');
      expect(path).toBeTruthy();
      return path!;
    });
    const readout = () => container.querySelector("p.text-dim")?.textContent;
    const leave = (pointerType: string) =>
      fireEvent(
        container.querySelector("svg")!,
        new PointerEvent("pointerleave", { pointerType }),
      );

    await fireEvent.pointerOver(korea);
    await leave("touch");
    expect(readout()).toContain(formatRegion("KR"));

    await leave("mouse");
    expect(readout()).toContain(m.stats_video_countries_hint());
  });
});
