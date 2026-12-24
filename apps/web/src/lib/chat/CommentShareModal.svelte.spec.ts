import type { CommentDto } from "#lib/api/generated/contracts.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import CommentShareModal from "./CommentShareModal.svelte";

vi.mock("svelte/transition", () => ({
  scale: () => ({ duration: 0 }),
  fade: () => ({ duration: 0 }),
  fly: () => ({ duration: 0 }),
}));

describe("CommentShareModal", () => {
  it("sends the quoted comment to the friends picked, then closes", async () => {
    const sent: unknown[] = [];
    server.use(
      http.get(apiUrl("/chat/friends"), () =>
        HttpResponse.json([
          { id: "u1", username: "lea", displayName: "Léa", avatarUrl: null },
        ]),
      ),
      http.get(apiUrl("/chat/conversations"), () =>
        HttpResponse.json({ items: [], hasMore: false }),
      ),
      http.post(apiUrl("/chat/recommendations"), async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ sent: 1 });
      }),
    );
    const onclose = vi.fn();
    renderWithQuery(CommentShareModal, {
      comment: {
        id: "c1",
        text: "Quelle fin !",
        spoilerTag: false,
        author: { displayName: "Malo" },
      } as CommentDto,
      targetType: "MEDIA",
      targetId: "m1",
      title: "Dune",
      href: "/app/media/movie/1",
      onclose,
    });

    const send = screen.getByRole("button", {
      name: m.chat_recommend_send_one(),
    });
    expect(send).toHaveProperty("disabled", true);

    await fireEvent.click(await screen.findByRole("button", { name: /Léa/ }));
    await fireEvent.click(send);

    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        usernames: ["lea"],
        work: "/app/media/movie/1",
        text: expect.stringContaining("> Quelle fin !\n— Malo · "),
      },
    ]);
  });
});
