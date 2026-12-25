import type {
  AdminUserDetailDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { chat } from "#lib/chat/chat.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import UserAccount from "./UserAccount.svelte";

const instance = vi.hoisted(() => ({ hosted: true }));
vi.mock("#lib/shell/hosted.js", () => ({
  isHostedInstance: () => instance.hosted,
}));

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

const DETAIL: AdminUserDetailDto = {
  user: {
    id: "u1",
    email: "camille@example.com",
    username: "camille",
    displayName: "Camille",
    avatarUrl: null,
    emailVerified: true,
    role: "USER",
    plan: "FREE",
    planExpiresAt: null,
    createdAt: "2026-03-14T00:00:00.000Z",
    lastActiveAt: "2026-11-20T00:00:00.000Z",
    inactivityWarningSentAt: null,
    suspendedUntil: null,
    deletionScheduledFor: null,
    deletionReason: null,
    xp: 0,
    invitation: { label: "Famille", createdByName: "Logan" },
    libraryCounts: { media: 3, games: 0, books: 2, music: 0 },
    enabledDomains: ["MEDIA", "BOOKS"],
    secondFactors: ["TOTP"],
    onboarded: false,
    online: false,
  },
  journey: {
    onboardedAt: null,
    acquisitionSource: null,
    acquisitionSourceOther: null,
    acceptedTermsVersion: "2026-09",
    acceptedTermsAt: "2026-03-14T00:00:00.000Z",
    ageBracket: "25-34",
  },
  security: {
    passkeys: 0,
    passwordless: false,
    recoveryCodesLeft: 8,
    apiKeys: [
      {
        id: "k1",
        name: "Home Assistant",
        suffix: "9f2a",
        lastUsedAt: null,
        expiresAt: null,
      },
    ],
    devices: [],
    pushSubscriptions: [],
    events: [
      {
        id: "e1",
        type: "PASSWORD_CHANGED",
        createdAt: "2026-10-02T09:12:00.000Z",
      },
    ],
  },
  preferences: {
    locale: "fr",
    timezone: "Europe/Paris",
    watchRegion: null,
    watchProviderCount: 0,
    notifyEmail: "WEEKLY",
    notifyPush: "DAILY",
    newsletter: false,
    newsletterOptInAt: null,
    profileAccess: "PRIVATE",
    defaultReviewVisibility: "FRIENDS",
    allowAdultContent: false,
  },
  imports: [
    {
      id: "i1",
      sourceId: "goodreads",
      status: "FAILURE",
      itemCount: 0,
      finishedAt: "2026-11-01T00:00:00.000Z",
    },
  ],
  recentAdditions: [],
  activity: {
    reviews: 7,
    comments: 0,
    followers: 5,
    following: 3,
    lists: 2,
    reports: 0,
  },
  engagement: { achievements: 0, sharedListMemberships: 2, savedViews: 4 },
  moderation: {
    decisions: [
      {
        id: "d1",
        measure: "REVIEW_REMOVED",
        tosClause: "§6.2",
        decidedAt: "2026-09-03T10:00:00.000Z",
        decidedByName: "Logan",
      },
    ],
    reportsFiled: 0,
    blocking: 1,
    blockedBy: 0,
  },
};

let planPatched = false;
let planBody: unknown = null;

beforeEach(() => {
  instance.hosted = true;
  planPatched = false;
  planBody = null;
  auth.user = { id: "admin", role: "ADMIN" } as UserDto;
  server.use(
    http.get(apiUrl("/admin/users/u1/sessions"), () => HttpResponse.json([])),
    http.get(apiUrl("/admin/users/u1/library-stats"), () =>
      HttpResponse.json({
        movies: 2,
        series: 1,
        anime: 0,
        games: 0,
        books: 2,
        music: 0,
        total: 5,
      }),
    ),
    http.patch(apiUrl("/admin/users/u1/plan"), async ({ request }) => {
      planPatched = true;
      planBody = await request.json();
      return HttpResponse.json({ plan: "PREMIUM", expiresAt: null });
    }),
  );
});

describe("Admin account page", () => {
  it("lays the account out in sections reachable from its menu", async () => {
    renderWithQuery(UserAccount, { detail: DETAIL });

    const nav = screen.getByRole("navigation", {
      name: m.admin_user_sections(),
    });

    for (const label of [
      m.common_account(),
      m.common_security(),
      m.admin_user_section_preferences(),
      m.admin_user_section_moderation(),
    ]) {
      expect(within(nav).getByRole("link", { name: label })).toBeTruthy();
    }

    expect(
      screen.getByRole("heading", { level: 1, name: "Camille" }),
    ).toBeTruthy();
    await screen.findByText(m.media_movies());
  });

  it("shows the journey, security and moderation facts", async () => {
    renderWithQuery(UserAccount, { detail: DETAIL });

    expect(
      screen.getByText(m.admin_user_age_value({ bracket: "25-34" })),
    ).toBeTruthy();
    expect(screen.getByText(m.admin_user_onboarding_pending())).toBeTruthy();
    expect(screen.getByText("Home Assistant")).toBeTruthy();
    expect(screen.getByText(m.admin_user_api_key_never())).toBeTruthy();
    expect(screen.getByText(m.admin_user_measure_review())).toBeTruthy();
    expect(
      screen.getByText(m.admin_user_imports_failed({ count: 1 })),
    ).toBeTruthy();
    await screen.findByText(m.media_movies());
  });

  it("opens a conversation with the account, friend or not", async () => {
    appConfig.chatEnabled = true;
    let opened: unknown = null;
    server.use(
      http.post(apiUrl("/chat/conversations"), async ({ request }) => {
        opened = await request.json();
        return HttpResponse.json({ id: "cv1" });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(UserAccount, { detail: DETAIL });

    await user.click(screen.getByRole("button", { name: m.profile_message() }));

    await waitFor(() => expect(chat.activeId).toBe("cv1"));
    expect(opened).toEqual({ username: "camille" });
    appConfig.chatEnabled = false;
  });

  it("changes the plan from the page", async () => {
    const user = userEvent.setup();
    renderWithQuery(UserAccount, { detail: DETAIL });

    await user.click(
      screen.getByRole("combobox", {
        name: new RegExp(m.admin_users_plan()),
      }),
    );
    await user.click(
      await screen.findByRole("option", { name: m.common_premium() }),
    );

    await waitFor(() => expect(planPatched).toBe(true));
  });

  // A premium grant had no end: a trial stayed premium for good (audit
  // 2026-11-17, PRM-05). The date is optional, the end of that day.
  it("sets an optional end date on a premium grant", async () => {
    const user = userEvent.setup();
    renderWithQuery(UserAccount, {
      detail: { ...DETAIL, user: { ...DETAIL.user, plan: "PREMIUM" } },
    });

    const until = screen.getByLabelText(m.admin_users_plan_until());
    await user.type(until, "2026-12-31");
    until.dispatchEvent(new Event("change", { bubbles: true }));

    await waitFor(() =>
      expect(planBody).toEqual({
        plan: "PREMIUM",
        expiresAt: "2026-12-31T23:59:59.999Z",
      }),
    );
  });

  it("offers no end date to a free account", () => {
    renderWithQuery(UserAccount, { detail: DETAIL });

    expect(screen.queryByLabelText(m.admin_users_plan_until())).toBeNull();
  });

  // Plans and the newsletter are loomkeep.app's: a self-host has neither.
  it("shows a self-host no plan and no newsletter preference", () => {
    instance.hosted = false;
    renderWithQuery(UserAccount, {
      detail: { ...DETAIL, user: { ...DETAIL.user, plan: "PREMIUM" } },
    });

    expect(
      screen.queryByRole("combobox", {
        name: new RegExp(m.admin_users_plan()),
      }),
    ).toBeNull();
    expect(screen.queryByText(m.common_premium())).toBeNull();
    expect(screen.queryByText(m.common_newsletter())).toBeNull();
  });
});

describe("Admin account page without e-mail", () => {
  afterEach(() => {
    appConfig.mailConfigured = true;
  });

  it("hands the reset link over, selectable even where copying fails", async () => {
    appConfig.mailConfigured = false;
    server.use(
      http.post(apiUrl("/admin/users/u1/reset-password-url"), () =>
        HttpResponse.json({
          url: "https://media.example.org/reset-password?token=abc",
        }),
      ),
    );
    const user = userEvent.setup();
    renderWithQuery(UserAccount, { detail: DETAIL });

    expect(
      screen.queryByRole("button", { name: m.admin_users_send_reset() }),
    ).toBeNull();
    await user.click(
      screen.getByRole("button", { name: m.admin_users_create_reset_link() }),
    );

    const field = await screen.findByRole<HTMLInputElement>("textbox", {
      name: m.admin_users_reset_link_title(),
    });
    expect(field.value).toBe(
      "https://media.example.org/reset-password?token=abc",
    );
  });
});

describe("Admin account page, V2", () => {
  beforeEach(() => {
    applyUiVersion(true);
    visit("/app/admin/users/u1");
  });
  afterEach(() => applyUiVersion(false));

  it("shows one part at a time, and says the account's state in words", async () => {
    const user = userEvent.setup();
    renderWithQuery(UserAccount, { detail: DETAIL });

    expect(
      screen.getByText(
        `${m.admin_user_state_two_factor()}, ${m.admin_user_state_onboarding()}`,
      ),
    ).toBeTruthy();
    expect(screen.getByText(m.admin_user_delete_body())).toBeTruthy();
    expect(screen.queryByText("Home Assistant")).toBeNull();

    await user.click(screen.getByRole("tab", { name: m.common_security() }));
    expect(await screen.findByText("Home Assistant")).toBeTruthy();
  });

  it("counts the activity without loading it, and opens only what exists", async () => {
    let loaded = 0;
    server.use(
      http.get(apiUrl("/admin/users/u1/reviews"), () => {
        loaded += 1;
        return HttpResponse.json([]);
      }),
    );
    visit("/app/admin/users/u1?tab=social");
    const user = userEvent.setup();
    renderWithQuery(UserAccount, { detail: DETAIL });

    const row = (label: string, count: number) =>
      screen.getByRole<HTMLButtonElement>("button", {
        name: `${label} ${count}`,
      });
    expect(row(m.common_comments(), 0).disabled).toBe(true);
    expect(loaded).toBe(0);

    await user.click(row(m.admin_users_reviews(), 7));
    await waitFor(() => expect(loaded).toBe(1));
  });

  it("marks with a chevron the figures that lead somewhere", () => {
    renderWithQuery(UserAccount, { detail: DETAIL });

    expect(
      screen
        .getByRole("link", { name: new RegExp(m.admin_user_works_tracked()) })
        .getAttribute("href"),
    ).toContain("tab=library");
    expect(
      screen.queryByRole("link", { name: new RegExp(m.admin_user_joined()) }),
    ).toBeNull();
  });

  /** Records the writes sent to the account, by method and path. */
  function recordWrites() {
    const sent: { call: string; body: unknown }[] = [];
    server.use(
      ...(["post", "patch", "delete"] as const).map((method) =>
        http[method](
          apiUrl("/admin/users/u1/:action?/:rest?"),
          async ({ request }) => {
            const path = new URL(request.url).pathname.split("/users/u1")[1];
            const text = await request.text();
            sent.push({
              call: `${request.method} ${path}`.trim(),
              body: text ? JSON.parse(text) : null,
            });
            return HttpResponse.json({});
          },
        ),
      ),
    );
    return sent;
  }

  it("lifts a suspension and cancels a deletion from the banners", async () => {
    const sent = recordWrites();
    const user = userEvent.setup();
    renderWithQuery(UserAccount, {
      detail: {
        ...DETAIL,
        user: {
          ...DETAIL.user,
          suspendedUntil: "2027-01-08T12:00:00.000Z",
          deletionScheduledFor: "2027-01-01T00:00:00.000Z",
        },
      },
    });

    await user.click(
      screen.getByRole("button", { name: m.admin_users_reactivate() }),
    );
    await waitFor(() => expect(sent).toHaveLength(1));

    await user.click(
      screen.getByRole("button", { name: m.settings_delete_account_cancel() }),
    );
    // Confirmed first: the member is told an admin did it.
    expect(sent).toHaveLength(1);
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: m.settings_delete_account_cancel(),
      }),
    );
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map(({ call }) => call)).toEqual([
      "POST /reactivate",
      "POST /deletion/cancel",
    ]);
  });

  it("logs the account out everywhere once confirmed", async () => {
    const sent = recordWrites();
    const session = (id: string) => ({
      id,
      userAgent: "Mozilla/5.0 (Windows NT 10.0)",
      lastUsedAt: "2026-12-21T21:27:00.000Z",
      createdAt: "2026-12-21T21:27:00.000Z",
    });
    server.use(
      http.get(apiUrl("/admin/users/u1/sessions"), () =>
        HttpResponse.json([session("s1"), session("s2")]),
      ),
    );
    visit("/app/admin/users/u1?tab=security");
    const user = userEvent.setup();
    renderWithQuery(UserAccount, { detail: DETAIL });

    await user.click(
      await screen.findByRole("button", { name: m.admin_user_log_out_all() }),
    );
    expect(sent).toHaveLength(0);
    await user.click(
      await screen.findByRole("button", {
        name: m.admin_users_revoke_all_confirm(),
      }),
    );
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent.map(({ call }) => call)).toEqual(["DELETE /sessions"]);
  });

  it("deletes the account with its username typed and a reason given", async () => {
    const sent = recordWrites();
    const user = userEvent.setup();
    renderWithQuery(UserAccount, { detail: DETAIL });

    await user.click(screen.getByRole("button", { name: m.common_delete() }));
    const dialog = within(await screen.findByRole("dialog"));
    const confirm = dialog.getByRole<HTMLButtonElement>("button", {
      name: m.admin_users_delete_permanently(),
    });

    await user.type(
      dialog.getByRole("textbox", { name: m.admin_user_delete_confirm() }),
      "camille",
    );
    expect(confirm.disabled).toBe(true);
    await user.type(
      dialog.getByRole("textbox", {
        name: new RegExp(m.admin_user_delete_facts()),
      }),
      "Spam",
    );
    await user.click(confirm);

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      call: "DELETE",
      body: { reasonText: "Spam", legalBasis: "TOS_BREACH", tosClause: "" },
    });
  });
});
