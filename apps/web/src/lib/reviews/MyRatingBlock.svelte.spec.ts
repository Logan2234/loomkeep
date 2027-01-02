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
  return renderWithQuery(MyRatingBlock, {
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

  const clear = async () =>
    fireEvent.click(
      await screen.findByRole("button", { name: m.reviews_rating_clear() }),
    );

  it("shows no toast for a rating given, changed or cleared without a text", async () => {
    renderBlock({ ...review, text: null });
    await fireEvent.keyDown(await slider(), { key: "End" });
    await waitFor(() => expect(saved).toHaveLength(1));

    await clear();
    await waitFor(() => expect(removed).toBe(1));
    expect(toast.items).toEqual([]);
  });

  it("holds the deletion of a written review until the undo toast leaves", async () => {
    renderBlock(review);
    await clear();

    await waitFor(() =>
      expect(screen.getByText(m.reviews_write_yours())).toBeTruthy(),
    );
    expect(toast.items.map((item) => item.message)).toEqual([
      m.reviews_deleted_toast(),
    ]);
    expect(removed).toBe(0);

    toast.dismiss(toast.items[0].id);
    await waitFor(() => expect(removed).toBe(1));
  });

  it("brings a written review back on undo, without a call", async () => {
    renderBlock(review);
    await clear();
    toast.selectAction(toast.items[0].id);

    await waitFor(() =>
      expect(screen.getByText(m.reviews_edit_yours())).toBeTruthy(),
    );
    expect((await slider()).getAttribute("aria-valuenow")).toBe("6");
    expect(removed).toBe(0);
    expect(saved).toEqual([]);
  });

  it("keeps the text when rated again before the toast leaves", async () => {
    renderBlock(review);
    await clear();
    await fireEvent.keyDown(await slider(), { key: "End" });

    await waitFor(() =>
      expect(saved).toMatchObject([{ rating: 10, text: review.text }]),
    );
    expect(toast.items).toEqual([]);
    expect(removed).toBe(0);
  });

  it("deletes a review from its window before sending the rating given next", async () => {
    const sent: string[] = [];
    renderBlock(review);
    server.use(
      http.delete(URL, async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        sent.push("delete");
        return new HttpResponse(null, { status: 204 });
      }),
      http.put(URL, () => {
        sent.push("put");
        return HttpResponse.json(review);
      }),
    );
    await fireEvent.click(await screen.findByText(m.reviews_edit_yours()));
    await fireEvent.click(
      await screen.findByRole("button", { name: m.common_delete() }),
    );
    await waitFor(() =>
      expect(screen.getByText(m.reviews_write_yours())).toBeTruthy(),
    );
    await fireEvent.keyDown(await slider(), { key: "End" });

    await waitFor(() => expect(sent).toEqual(["delete", "put"]));
    expect(toast.items).toEqual([]);
  });

  it("never deletes a review written anew before the toast leaves", async () => {
    renderBlock(review);
    await clear();
    await fireEvent.click(await screen.findByText(m.reviews_write_yours()));
    const waves = await screen.findAllByRole("slider", {
      name: m.reviews_rating_out_of_ten(),
    });
    await fireEvent.keyDown(waves.at(-1)!, { key: "End" });
    await fireEvent.click(
      screen.getByRole("button", { name: m.common_publish() }),
    );

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(toast.items).toEqual([]);
    expect(removed).toBe(0);
  });

  it("sends the rating just given when the page moves on to another work, and keeps the next one shown", async () => {
    const next = apiUrl("/reviews/me/MEDIA/media-2");
    const sent: string[] = [];

    let answerFirst = () => {};

    const { rerender } = renderBlock(null);
    server.use(
      http.get(next, () => HttpResponse.json(null)),
      http.put(URL, async () => {
        sent.push("media-1");
        await new Promise<void>((resolve) => (answerFirst = resolve));
        return HttpResponse.json(review);
      }),
      http.put(next, async () => {
        sent.push("media-2");
        return HttpResponse.json({ ...review, rating: 0 });
      }),
    );
    await fireEvent.keyDown(await slider(), { key: "End" });

    await rerender({
      // Its own `props` key is unwrapped: this one is the harness's.
      props: {
        props: {
          targetType: "MEDIA",
          targetId: "media-2",
          workTitle: "Andor",
          compact: true,
        },
      },
    });
    await fireEvent.keyDown(await slider(), { key: "Home" });
    await waitFor(() => expect(sent).toContain("media-1"));
    answerFirst();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect((await slider()).getAttribute("aria-valuenow")).toBe("0");

    await waitFor(() => expect(sent).toEqual(["media-1", "media-2"]));
  });

  it("offers 0 as a real score", async () => {
    renderBlock(null);
    await fireEvent.keyDown(await slider(), { key: "Home" });

    await waitFor(() => expect(saved).toMatchObject([{ rating: 0 }]));
  });
});
