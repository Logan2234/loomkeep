import { keys } from "#lib/api/keys.js";
import { apiUrl, server } from "#lib/test/msw.js";
import QueryHarness from "#lib/test/QueryHarness.svelte";
import { QueryClient } from "@tanstack/svelte-query";
import { render, screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import ChatWorkPicker from "./ChatWorkPicker.svelte";

const hit = (title: string, isAdult = false) => ({
  kind: "BOOK",
  title,
  imageUrl: null,
  href: `/app/books/${title}`,
  year: 1965,
  isAdult,
});

// Both read the same cache entry: another shape there broke the picker.
it("offers the works the global search already found, 18+ left out", async () => {
  const answer = { items: [hit("Dune"), hit("Adult", true)] };
  server.use(
    http.get(apiUrl("/search/works"), () => HttpResponse.json(answer)),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  client.setQueryData(keys.search.works("dune", "local"), answer);
  client.setQueryData(keys.search.works("dune", "all"), answer);

  render(QueryHarness, {
    props: {
      client,
      component: ChatWorkPicker,
      props: { query: "dune", onpick: vi.fn(), oncancel: vi.fn() },
    },
  });

  expect(await screen.findByText("Dune")).toBeTruthy();
  expect(screen.queryByText("Adult")).toBeNull();
});
