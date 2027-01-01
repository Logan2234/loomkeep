import type { SavedViewDto } from "#lib/api/generated/contracts.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { expect, it } from "vitest";
import SavedViewWidget from "./SavedViewWidget.svelte";

// The widget shows the view it is named after: a filter left out of its
// request showed other works than the page it links to.
it.each([
  ["GAMES", "/games", { platforms: ["PC"] }, "platform=PC"],
  ["BOOKS", "/books", { freeToRead: true }, "free=true"],
  ["BOOKS", "/books", { ownership: ["NONE"] }, "ownership=NONE"],
  ["MEDIA", "/media", { onMyServices: true }, "services=mine"],
] as const)("asks %s for the view's own filter", async (...row) => {
  const [domain, path, filters, param] = row;
  const asked: string[] = [];
  server.use(
    http.get(apiUrl("/saved-views"), () =>
      HttpResponse.json([
        {
          id: "v1",
          name: "Ma vue",
          domain,
          filters,
        } as unknown as SavedViewDto,
      ]),
    ),
    http.get(apiUrl(path), ({ request }) => {
      asked.push(new URL(request.url).search);
      return HttpResponse.json({ items: [], hasMore: false });
    }),
  );

  renderWithQuery(SavedViewWidget, {
    widget: {
      id: "w1",
      type: "savedView",
      x: 0,
      y: 0,
      w: 4,
      h: 2,
      config: { viewId: "v1" },
    },
    size: { width: 640, height: 320 },
  });

  await waitFor(() => expect(asked).toHaveLength(1));
  expect(asked[0]).toContain(param);
});
