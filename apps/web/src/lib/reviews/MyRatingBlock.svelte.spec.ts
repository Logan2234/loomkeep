import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import MyRatingBlock from "./MyRatingBlock.svelte";

const URL = apiUrl("/reviews/me/MEDIA/media-1");
const review = {
  id: "review-1",
  rating: 6,
  text: "Une saison qui prend son temps.",
  visibility: "PUBLIC",
  spoilerTag: true,
};

let saved: unknown[] = [];
let removed = 0;

function renderBlock(mine: object | null) {
  server.use(
    http.get(URL, () => HttpResponse.json(mine)),
    http.put(URL, async ({ request }) => {
      const body = (await request.json()) as object;
      saved.push(body);
      return HttpResponse.json({ ...review, ...body });
    }),
    http.delete(URL, () => {
      removed++;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithQuery(MyRatingBlock, {
    targetType: "MEDIA",
    targetId: "media-1",
    workTitle: "The Bear",
    compact: true,
  });
}

const slider = () =>
  screen.findByRole("slider", { name: m.reviews_rating_out_of_ten() });

describe("MyRatingBlock", () => {
  beforeEach(() => {
    saved = [];
    removed = 0;
    toast.items = [];
  });

  it("saves the rating the keys stop on, once, keeping the review's text", async () => {
    renderBlock(review);
    const wave = await slider();

    await fireEvent.keyDown(wave, { key: "ArrowRight" });
    await fireEvent.keyDown(wave, { key: "ArrowRight" });

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual({
      rating: 7,
      text: review.text,
      visibility: "PUBLIC",
      spoilerTag: true,
    });
  });

  it("takes a first rating back on undo", async () => {
    renderBlock(null);
    await fireEvent.keyDown(await slider(), { key: "End" });
    await waitFor(() => expect(toast.items).toHaveLength(1));
    expect(saved).toHaveLength(1);

    toast.items[0].actions[0].onSelect();

    await waitFor(() => expect(removed).toBe(1));
  });

  it("offers 0 as a real score", async () => {
    renderBlock(null);
    await fireEvent.keyDown(await slider(), { key: "Home" });

    await waitFor(() => expect(saved).toMatchObject([{ rating: 0 }]));
  });
});
