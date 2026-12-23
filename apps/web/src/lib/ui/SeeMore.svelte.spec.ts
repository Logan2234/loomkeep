import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import SeeMore from "./SeeMore.svelte";

afterEach(() => applyUiVersion(false));

describe("SeeMore", () => {
  it("offers to fold back in the V1", () => {
    render(SeeMore, { expanded: true, onclick: vi.fn() });
    expect(
      screen.getByRole("button", { name: m.common_see_less() }),
    ).toBeTruthy();
  });

  it("goes away once unfolded in the V2", async () => {
    applyUiVersion(true);
    const { rerender } = render(SeeMore, { expanded: false, onclick: vi.fn() });
    expect(
      screen.getByRole("button", { name: m.common_see_more() }),
    ).toBeTruthy();

    await rerender({ expanded: true });
    await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
  });
});
