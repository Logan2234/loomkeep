import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import UserLibraryModal from "./UserLibraryModal.svelte";

const entry = (title: string, href: string | null, favorite: boolean) => ({
  id: title,
  title,
  imageUrl: null,
  href,
  status: "FINISHED",
  favorite,
  addedAt: "2026-03-14T00:00:00.000Z",
});

it("links the works that have a page and marks the favorites", async () => {
  server.use(
    http.get(apiUrl("/admin/users/u1/library/books"), () =>
      HttpResponse.json({
        items: [
          entry("Dune", "/app/books/dune", true),
          entry("Ubik", null, false),
        ],
        hasMore: false,
      }),
    ),
  );
  renderWithQuery(UserLibraryModal, {
    userId: "u1",
    kind: "books",
    title: "Books",
    owner: "Alice",
    count: 2,
    onClose: vi.fn(),
  });

  const link = await screen.findByRole("link", { name: /Dune/ });
  expect(link.getAttribute("href")).toBe("/app/books/dune");
  expect(link.textContent).toContain(m.common_favorite());
  expect(screen.getByText("Ubik").closest("a")).toBeNull();
});
