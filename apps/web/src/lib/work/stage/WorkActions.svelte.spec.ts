import { m } from "#lib/paraglide/messages.js";
import { layout } from "#lib/shell/layout.svelte.js";
import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { WorkAction } from "./work-action";
import WorkActions from "./WorkActions.svelte";

beforeEach(() => {
  layout.compact = false;
});

const remove: WorkAction = {
  label: "Remove",
  icon: "trash",
  danger: true,
  onSelect: vi.fn(),
};
const mute: WorkAction = { label: "Mute", icon: "bell", onSelect: vi.fn() };

async function removeLine(menu: WorkAction[]) {
  render(WorkActions, {
    bar: false,
    listTarget: { type: "PODCAST", id: null, href: "/app/podcasts/1" },
    onToggleFavorite: vi.fn(),
    onShare: vi.fn(),
    menu,
  });
  await userEvent.click(
    screen.getByRole("button", { name: m.common_more_actions() }),
  );
  return screen.findByRole("menuitem", { name: "Remove" });
}

it("rules off the destructive line from the ones above it", async () => {
  expect((await removeLine([mute, remove])).className).toContain("border-t");
});

it("draws no rule above a destructive line on its own", async () => {
  expect((await removeLine([remove])).className).not.toContain("border-t");
});
