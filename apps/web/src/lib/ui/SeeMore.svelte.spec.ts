import { m } from "#lib/paraglide/messages.js";
import { render, screen, waitFor } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";
import SeeMore from "./SeeMore.svelte";

describe("SeeMore", () => {
  it("goes away once unfolded", async () => {
    const { rerender } = render(SeeMore, { expanded: false, onclick: vi.fn() });
    expect(
      screen.getByRole("button", { name: m.common_see_more() }),
    ).toBeTruthy();

    await rerender({ expanded: true });
    await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
  });
});
