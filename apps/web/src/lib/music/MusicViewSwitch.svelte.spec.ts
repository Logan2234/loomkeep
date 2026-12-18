import { m } from "#lib/paraglide/messages.js";
import { goto, visit } from "#lib/test/navigation.svelte.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MusicViewSwitch from "./MusicViewSwitch.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

describe("MusicViewSwitch (MUS-32)", () => {
  it("switches view without dropping the library's other parameters", async () => {
    visit("/app/music?statut=LISTENED&vue=artistes");
    render(MusicViewSwitch);

    await userEvent.click(
      screen.getByRole("button", { name: m.common_albums() }),
    );

    expect(goto).toHaveBeenLastCalledWith("?statut=LISTENED", {
      reset: false,
    });
  });
});
