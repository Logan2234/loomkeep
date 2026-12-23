import type { HomeWidgetConfigBody } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import WidgetConfigModal from "./WidgetConfigModal.svelte";

const site = {
  kind: "url" as const,
  url: "https://jellyfin.example.com",
  label: "Jellyfin",
};

function configure() {
  const onapply = vi.fn<(config: HomeWidgetConfigBody) => void>();
  const onclose = vi.fn();
  renderWithQuery(WidgetConfigModal, {
    widget: {
      id: "k",
      type: "quickLinks",
      x: 0,
      y: 0,
      w: 12,
      h: 3,
      config: { links: [site] },
    },
    onapply,
    onclose,
  });
  const trigger = screen.getByRole("button", {
    name: m.home_quick_links_icon({ name: site.label }),
  });

  return { onapply, onclose, trigger };
}

beforeEach(() => applyUiVersion(true));
afterEach(() => applyUiVersion(false));

it.each([
  ["an icon of the set", "tv", "tv"],
  ["a suggested emoji", "🎧", "🎧"],
])("gives a link to a site %s", async (_, choice, icon) => {
  const { onapply, trigger } = configure();

  await fireEvent.click(trigger);
  await fireEvent.click(await screen.findByRole("button", { name: choice }));
  await fireEvent.click(screen.getByRole("button", { name: m.common_apply() }));

  expect(onapply).toHaveBeenCalledWith({ links: [{ ...site, icon }] });
});

it("keeps the first emoji of what is typed, and ignores plain text", async () => {
  const { onapply, trigger } = configure();

  await fireEvent.click(trigger);
  const field = await screen.findByRole("textbox", {
    name: m.home_quick_links_icon_own(),
  });
  await fireEvent.input(field, { target: { value: "🚀🎲" } });
  await fireEvent.input(field, { target: { value: "abc" } });
  await fireEvent.click(screen.getByRole("button", { name: m.common_apply() }));

  expect(onapply).toHaveBeenCalledWith({ links: [{ ...site, icon: "🚀" }] });
});

it("closes only the icons on Escape", async () => {
  const { onclose, trigger } = configure();

  await fireEvent.click(trigger);
  await screen.findByRole("button", { name: "tv" });
  await fireEvent.keyDown(document.activeElement!, { key: "Escape" });

  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "tv" })).toBeNull(),
  );
  expect(onclose).not.toHaveBeenCalled();
});
