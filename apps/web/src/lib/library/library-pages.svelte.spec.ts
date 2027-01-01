import { apiUrl, server } from "#lib/test/msw.js";
import { visit } from "#lib/test/navigation.svelte.js";
import { renderWithQuery } from "#lib/test/render.js";
import { waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import Books from "../../routes/app/books/+page.svelte";
import Games from "../../routes/app/games/+page.svelte";
import Media from "../../routes/app/media/+page.svelte";
import Music from "../../routes/app/music/+page.svelte";

vi.mock("$app/state", () => import("#lib/test/navigation.svelte.js"));
vi.mock("$app/navigation", () => import("#lib/test/navigation.svelte.js"));

// Each page hands the filters to its own API calls: one left out filtered
// nothing, while the toolbar said it did.
it.each([
  ["media", Media],
  ["games", Games],
  ["books", Books],
  ["music", Music],
] as const)("filters /app/%s by possession", async (path, Page) => {
  const asked = new Map<string, string | null>();
  server.use(
    http.get(apiUrl("/*"), ({ request }) => {
      const url = new URL(request.url);
      asked.set(
        url.pathname.split("/").at(-1)!,
        url.searchParams.get("ownership"),
      );
      if (url.pathname.endsWith("/pile"))
        return HttpResponse.json({ entries: 0, amount: 0, unknown: 0 });
      return url.pathname.endsWith(`/${path}`)
        ? HttpResponse.json({ items: [], total: 0, hasMore: false })
        : HttpResponse.json([]);
    }),
  );
  visit(`/app/${path}?ownership=NONE`);
  renderWithQuery(Page, {});

  await waitFor(() => {
    for (const call of [path, "pile", "status-counts"])
      expect(asked.get(call)).toBe("NONE");
  });
});
