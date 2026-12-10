import type {
  AccountDataOverviewDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { DOMAINS } from "#lib/constants/domains.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, within } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WhatWeKnowPage from "./+page.svelte";

const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));
vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

function overview(
  overrides: Partial<AccountDataOverviewDto> = {},
): AccountDataOverviewDto {
  const reach = (
    domain: AccountDataOverviewDto["shared"]["library"][0]["domain"],
    count: number,
    members: boolean,
  ) => ({
    domain,
    count,
    members,
    friends: true,
  });
  return {
    profileAccess: "PRIVATE",
    inactiveAccountDeletion: false,
    shared: {
      profile: { members: "IDENTITY", friends: "FULL" },
      library: [reach("MEDIA", 10, false), reach("GAMES", 4, false)],
      activity: [reach("MEDIA", 30, false), reach("GAMES", 2, false)],
      reviews: { total: 2, members: 0, friends: 2 },
      lists: { total: 0, members: 0, friends: 0 },
      comments: 7,
      connections: 5,
      connectionsMembers: false,
      connectionsFriends: true,
      messages: 12,
      pseudonymous: false,
    },
    private: {
      sessions: 3,
      notes: 16,
      ownership: 16,
      goalsAndViews: 3,
      notifications: 9,
      security: 3,
    },
    leaving: {
      reviews: 2,
      comments: 7,
      listItemsAdded: 0,
      transferredLists: 1,
    },
    ...overrides,
  };
}

function serve(data: AccountDataOverviewDto) {
  server.use(
    http.get(apiUrl("/users/me/data-overview"), () => HttpResponse.json(data)),
  );
}

beforeEach(() => {
  auth.user = { enabledDomains: ["MEDIA", "GAMES"] } as unknown as UserDto;
  appConfig.socialEnabled = true;
  instance.hosted = true;
});

afterEach(() => {
  auth.user = null;
  appConfig.socialEnabled = false;
});

describe("What Loomkeep knows about me", () => {
  it("shows what members and friends reach of a private profile", async () => {
    serve(overview());
    renderWithQuery(WhatWeKnowPage, {});

    await screen.findByText(m.settings_data_overview_q1_private());
    const table = screen.getByRole("table");
    const library = within(table).getByRole("rowheader", {
      name: new RegExp(
        m.settings_data_overview_row_library({
          domains: `${DOMAINS.MEDIA.label}, ${DOMAINS.GAMES.label}`,
        }),
      ),
    });
    const reviews = within(table)
      .getByRole("rowheader", {
        name: new RegExp(m.settings_data_overview_row_reviews()),
      })
      .closest("tr")!;

    expect(library).toBeTruthy();
    expect(
      within(table).getByText(m.settings_data_overview_identity_only()),
    ).toBeTruthy();
    expect(
      within(reviews).getByText(
        m.settings_data_overview_reached({ reached: "0", total: "2" }),
      ),
    ).toBeTruthy();
  });

  it("says nobody else sees anything when social features are off", async () => {
    appConfig.socialEnabled = false;
    serve(overview());
    renderWithQuery(WhatWeKnowPage, {});

    await screen.findByText(m.settings_data_overview_q1_off());
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lists only the retention rules this instance applies", async () => {
    instance.hosted = false;
    serve(overview({ inactiveAccountDeletion: true }));
    renderWithQuery(WhatWeKnowPage, {});

    await screen.findByText(m.settings_data_overview_keep_inactive());
    expect(
      screen.queryByText(m.settings_data_overview_keep_backups()),
    ).toBeNull();
  });
});
