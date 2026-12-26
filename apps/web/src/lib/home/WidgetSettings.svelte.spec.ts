import type {
  HomeWidgetBody,
  HomeWidgetConfigBody,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WidgetSettings from "./WidgetSettings.svelte";

const SITE = {
  kind: "url" as const,
  url: "https://jellyfin.example.com",
  label: "Jellyfin",
};

function settings(
  type: HomeWidgetBody["type"],
  config: HomeWidgetConfigBody = {},
  phone = false,
) {
  const onchange = vi.fn<(config: HomeWidgetConfigBody) => void>();
  const view = renderWithQuery(WidgetSettings, {
    widget: { type, config },
    phone,
    onchange,
  });
  return { onchange, ...view };
}

const button = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  applyUiVersion(true);
  auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
  appConfig.socialEnabled = true;
});
afterEach(() => {
  applyUiVersion(false);
  auth.user = null;
  appConfig.socialEnabled = false;
});

it("applies each choice at once, next to the ones already made", async () => {
  const { onchange } = settings("toWatch", { mediaTypes: ["MOVIE"] });

  await userEvent.click(button(m.media_series_plural()));
  expect(onchange).toHaveBeenLastCalledWith({
    mediaTypes: ["MOVIE", "SERIES"],
  });

  await userEvent.click(button(m.home_config_display_featured()));
  expect(onchange).toHaveBeenLastCalledWith({
    mediaTypes: ["MOVIE"],
    display: "featured",
  });
});

it("leaves posters unsaid on a computer, not on a phone", async () => {
  const computer = settings("toWatch", { display: "featured" });
  await userEvent.click(button(m.home_config_display_posters()));
  expect(computer.onchange).toHaveBeenLastCalledWith({});
  computer.unmount();

  const phone = settings("toWatch", { display: "featured" }, true);
  await userEvent.click(button(m.home_config_display_posters()));
  expect(phone.onchange).toHaveBeenLastCalledWith({ display: "posters" });
});

it("sorts the lists, and keeps those shared or not", async () => {
  const { onchange } = settings("myLists");

  await userEvent.click(button(m.lists_sort_count()));
  expect(onchange).toHaveBeenLastCalledWith({ sort: "size" });

  await userEvent.click(
    screen.getByRole("switch", { name: m.home_config_lists_shared() }),
  );
  expect(onchange).toHaveBeenLastCalledWith({ ownOnly: true });
});

it("saves what is written on closing, without waiting for the pause", async () => {
  const { onchange, unmount } = settings("dividerHorizontal", { text: "Soir" });

  await userEvent.type(screen.getByRole("textbox"), "ée");
  expect(onchange).not.toHaveBeenCalled();
  unmount();

  expect(onchange).toHaveBeenCalledExactlyOnceWith({ text: "Soirée" });
});

describe("quick links", () => {
  const field = () =>
    screen.getByRole("textbox", { name: m.home_quick_links_add_label() });

  it("adds a page by its name", async () => {
    const { onchange } = settings("quickLinks", { links: [SITE] });

    await userEvent.type(field(), "notif");
    await userEvent.click(button(m.common_notifications()));

    expect(onchange).toHaveBeenCalledWith({
      links: [SITE, { kind: "app", id: "notifications" }],
    });
  });

  it("adds a site from an address, with or without its https", async () => {
    const { onchange } = settings("quickLinks", { links: [] });

    await userEvent.type(field(), "www.letterboxd.com/films{Enter}");

    expect(onchange).toHaveBeenCalledWith({
      links: [
        {
          kind: "url",
          url: "https://www.letterboxd.com/films",
          label: "letterboxd.com",
        },
      ],
    });
  });

  it("renames a site, and takes its old name back when left empty", async () => {
    const { onchange } = settings("quickLinks", { links: [SITE] });
    const name = screen.getByRole("textbox", {
      name: m.home_quick_links_rename({ name: SITE.label }),
    });

    await userEvent.clear(name);
    await userEvent.tab();
    expect(onchange).not.toHaveBeenCalled();
    expect(name).toHaveProperty("value", SITE.label);

    await userEvent.clear(name);
    await userEvent.type(name, "Films{Enter}");
    expect(onchange).toHaveBeenCalledExactlyOnceWith({
      links: [{ ...SITE, label: "Films" }],
    });
  });

  it("gives a site an icon, or the first emoji typed", async () => {
    const { onchange } = settings("quickLinks", { links: [SITE] });
    const icon = () => button(m.home_quick_links_icon({ name: SITE.label }));

    await fireEvent.click(icon());
    await fireEvent.click(await screen.findByRole("button", { name: "tv" }));
    expect(onchange).toHaveBeenLastCalledWith({
      links: [{ ...SITE, icon: "tv" }],
    });

    await fireEvent.click(icon());
    await fireEvent.input(
      await screen.findByRole("textbox", {
        name: m.home_quick_links_icon_own(),
      }),
      { target: { value: "🚀🎲" } },
    );
    expect(onchange).toHaveBeenLastCalledWith({
      links: [{ ...SITE, icon: "🚀" }],
    });
  });
});
