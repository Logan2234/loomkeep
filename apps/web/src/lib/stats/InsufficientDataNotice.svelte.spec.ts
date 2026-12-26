import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import InsufficientDataNotice from "./InsufficientDataNotice.svelte";

describe("InsufficientDataNotice in the V2", () => {
  beforeEach(() => applyUiVersion(true));
  afterEach(() => applyUiVersion(false));

  it("leads to every work of the library whose possession isn't filled in", () => {
    render(InsufficientDataNotice, { renseignedRatio: 0.12, domain: "GAMES" });

    const link = screen.getByRole("link", { name: m.stats_fill_games() });
    const { pathname, searchParams } = new URL(
      link.getAttribute("href")!,
      "http://localhost",
    );
    expect(pathname).toBe("/app/games");
    expect(searchParams.get("ownership")).toBe("NONE");
    // Finished games too, which the page leaves out with no pill picked.
    expect(searchParams.get("status")?.split(",")).toContain("COMPLETED");
    expect(
      screen.getByText(m.stats_insufficient_percent({ percent: 12 })),
    ).toBeTruthy();
  });

  it("links nowhere when it speaks for all the libraries", () => {
    render(InsufficientDataNotice, { renseignedRatio: 0 });
    expect(screen.queryByRole("link")).toBeNull();
  });
});
