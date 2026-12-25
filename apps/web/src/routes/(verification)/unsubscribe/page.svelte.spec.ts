import type { UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import UnsubscribePage from "./+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

it("unsubscribes once, whatever is refetched afterwards", async () => {
  let calls = 0;
  visit("/unsubscribe?token=reusable");
  server.use(
    http.post(apiUrl("/newsletter/unsubscribe"), () => {
      calls++;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const { client } = renderWithQuery(UnsubscribePage, {});
  expect(await screen.findByText(m.newsletter_unsubscribe_done())).toBeTruthy();

  // What coming back to the tab does to every query gone stale.
  await client.refetchQueries();

  expect(calls).toBe(1);
});

describe("in the V2", () => {
  afterEach(() => {
    applyUiVersion(false);
    auth.user = null;
  });

  const answer = (response: () => Response) => {
    applyUiVersion(true);
    visit("/unsubscribe?token=reusable");
    server.use(http.post(apiUrl("/newsletter/unsubscribe"), response));
    renderWithQuery(UnsubscribePage, {});
  };

  const choose = () =>
    screen.findByRole("link", { name: m.newsletter_choose() });

  it("leads back to the app, or to what else to receive", async () => {
    auth.user = { email: "lea@example.com" } as UserDto;
    answer(() => new HttpResponse(null, { status: 204 }));

    expect((await choose()).getAttribute("href")).toBe(
      "/app/settings/communications#newsletter",
    );
    expect(screen.getByText(m.newsletter_unsubscribed_title())).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: m.cancel_deletion_open() })
        .getAttribute("href"),
    ).toBe("/app");
  });

  it("points to the settings when the link is dead", async () => {
    answer(() =>
      HttpResponse.json(
        { code: ErrorCode.AuthInvalidVerificationToken },
        { status: 404 },
      ),
    );

    expect(await screen.findByText(m.link_dead_title())).toBeTruthy();
    expect(await choose()).toBeTruthy();
  });
});
