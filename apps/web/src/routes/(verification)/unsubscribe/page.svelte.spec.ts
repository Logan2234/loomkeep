import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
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
