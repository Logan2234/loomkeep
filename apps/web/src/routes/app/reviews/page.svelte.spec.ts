import { upsertReview } from "#lib/api/client.js";
import type { MyReviewDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { formatNumber } from "#lib/ui/format.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ReviewsPage from "./+page.svelte";

function review(
  id: string,
  title: string,
  targetType: MyReviewDto["targetType"],
  rating: number,
  createdAt: string,
  visibility: MyReviewDto["visibility"] = "FRIENDS",
): MyReviewDto {
  return {
    id,
    targetType,
    targetId: id,
    rating,
    text: null,
    visibility,
    spoilerTag: false,
    createdAt,
    updatedAt: createdAt,
    author: null,
    voteScore: 0,
    myVote: null,
    byFriend: false,
    target: { title, imageUrl: null, href: null },
  };
}

beforeEach(() => {
  appConfig.socialEnabled = true;
  server.use(
    http.get(apiUrl("/reviews/me"), () =>
      HttpResponse.json([
        review(
          "dune",
          "Dune : Deuxième partie",
          "MEDIA",
          9,
          "2026-10-02T00:00:00Z",
        ),
        review(
          "bg3",
          "Baldur's Gate 3",
          "GAME",
          10,
          "2026-09-21T00:00:00Z",
          "PUBLIC",
        ),
        review("oppen", "Oppenheimer", "MEDIA", 6, "2026-09-30T00:00:00Z"),
      ]),
    ),
  );
});

afterEach(() => {
  for (const item of toast.items) toast.dismiss(item.id);
  appConfig.socialEnabled = false;
  auth.user = null;
});

const titles = () =>
  screen
    .getAllByRole("listitem")
    .map((item) => item.querySelector(".font-display")?.textContent?.trim());

describe("Reviews page", () => {
  it("orders domain filters and includes enabled planned domains", async () => {
    auth.user = {
      enabledDomains: ["MEDIA", "GAMES", "BOARDGAMES"],
      domainOrder: ["BOARDGAMES", "GAMES", "MEDIA"],
    } as UserDto;
    renderWithQuery(ReviewsPage, {});
    const group = await screen.findByRole("group", {
      name: m.reviews_filter_domain(),
    });
    expect(
      within(group)
        .getAllByRole("button")
        .map((tab) => tab.textContent?.trim()),
    ).toEqual([
      m.common_all(),
      m.common_Boardgames(),
      m.common_Games(),
      m.common_Media(),
    ]);
    expect(
      (
        within(group).getByRole("button", {
          name: m.common_Boardgames(),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      within(group).queryByRole("button", { name: m.common_Podcasts() }),
    ).toBeNull();
  });

  it("sums up the reviews in figures", async () => {
    renderWithQuery(ReviewsPage, {});

    await screen.findByText(m.reviews_stat_count());
    const figure = (label: string) =>
      screen.getByText(label).closest("div")!.textContent;
    expect(figure(m.reviews_stat_count())).toContain("3");
    expect(figure(m.reviews_stat_average())).toContain(
      formatNumber(25 / 3, { maximumFractionDigits: 1 }),
    );
    expect(figure(m.reviews_stat_public())).toContain("1");
  });

  it("searches, filters by domain and sorts by rating", async () => {
    renderWithQuery(ReviewsPage, {});
    const user = userEvent.setup();
    await screen.findByText("Oppenheimer");

    expect(titles()).toEqual([
      "Dune : Deuxième partie",
      "Oppenheimer",
      "Baldur's Gate 3",
    ]);

    await user.click(
      screen.getByRole("combobox", {
        name: new RegExp(m.reviews_sort_label()),
      }),
    );
    await user.click(
      screen.getByRole("option", { name: m.reviews_sort_best() }),
    );
    expect(titles()).toEqual([
      "Baldur's Gate 3",
      "Dune : Deuxième partie",
      "Oppenheimer",
    ]);

    await user.click(screen.getByRole("button", { name: m.common_Media() }));
    expect(titles()).toEqual(["Dune : Deuxième partie", "Oppenheimer"]);

    await user.type(
      screen.getByRole("searchbox", { name: m.reviews_search() }),
      "oppen",
    );
    expect(titles()).toEqual(["Oppenheimer"]);
  });

  it("shows the bulk actions once a review is selected", async () => {
    renderWithQuery(ReviewsPage, {});
    const user = userEvent.setup();
    await screen.findByText("Oppenheimer");

    await user.click(
      screen.getByRole("button", { name: m.library_select_start() }),
    );
    await user.click(
      screen.getByRole("button", { name: "Dune : Deuxième partie" }),
    );

    const bar = await screen.findByRole("region", {
      name: m.reviews_selection_count({ count: 1 }),
    });
    await waitFor(() =>
      expect(
        within(bar).getByRole("button", { name: m.common_delete() }),
      ).toBeTruthy(),
    );
  });

  it("hides the selected reviews at once, deleting them once the toast leaves", async () => {
    const deleted: string[][] = [];
    server.use(
      http.post(apiUrl("/reviews/me/batch/delete"), async ({ request }) => {
        deleted.push(((await request.json()) as { ids: string[] }).ids);
        return HttpResponse.json({ deleted: 1 });
      }),
    );
    renderWithQuery(ReviewsPage, {});
    const user = userEvent.setup();
    await screen.findByText("Oppenheimer");
    await user.click(
      screen.getByRole("button", { name: m.library_select_start() }),
    );
    await user.click(
      screen.getByRole("button", { name: "Dune : Deuxième partie" }),
    );
    const bar = await screen.findByRole("region", {
      name: m.reviews_selection_count({ count: 1 }),
    });

    await user.click(
      within(bar).getByRole("button", { name: m.common_delete() }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Dune : Deuxième partie")).toBeNull(),
    );
    expect(toast.items.at(-1)?.message).toBe(
      m.reviews_batch_deleted_one({ count: 1 }),
    );
    expect(deleted).toEqual([]);

    toast.dismiss(toast.items.at(-1)!.id);
    await waitFor(() => expect(deleted).toEqual([["dune"]]));
  });

  it("deletes the selected reviews before another is written", async () => {
    const sent: string[] = [];
    server.use(
      http.post(apiUrl("/reviews/me/batch/delete"), async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        sent.push("delete");
        return HttpResponse.json({ deleted: 1 });
      }),
      http.put(apiUrl("/reviews/me/MEDIA/dune"), () => {
        sent.push("put");
        return HttpResponse.json({});
      }),
    );
    renderWithQuery(ReviewsPage, {});
    const user = userEvent.setup();
    await screen.findByText("Oppenheimer");
    await user.click(
      screen.getByRole("button", { name: m.library_select_start() }),
    );
    await user.click(
      screen.getByRole("button", { name: "Dune : Deuxième partie" }),
    );
    const bar = await screen.findByRole("region", {
      name: m.reviews_selection_count({ count: 1 }),
    });
    await user.click(
      within(bar).getByRole("button", { name: m.common_delete() }),
    );

    await upsertReview("MEDIA", "dune", {
      rating: 8,
      text: null,
      visibility: "FRIENDS",
      spoilerTag: false,
    });

    expect(sent).toEqual(["delete", "put"]);
  });

  it("brings the selected reviews back on undo, without deleting them", async () => {
    const deleted: string[][] = [];
    server.use(
      http.post(apiUrl("/reviews/me/batch/delete"), async ({ request }) => {
        deleted.push(((await request.json()) as { ids: string[] }).ids);
        return HttpResponse.json({ deleted: 1 });
      }),
    );
    renderWithQuery(ReviewsPage, {});
    const user = userEvent.setup();
    await screen.findByText("Oppenheimer");
    await user.click(
      screen.getByRole("button", { name: m.library_select_start() }),
    );
    await user.click(
      screen.getByRole("button", { name: "Dune : Deuxième partie" }),
    );
    const bar = await screen.findByRole("region", {
      name: m.reviews_selection_count({ count: 1 }),
    });

    await user.click(
      within(bar).getByRole("button", { name: m.common_delete() }),
    );
    toast.selectAction(toast.items.at(-1)!.id);

    expect(await screen.findByText("Dune : Deuxième partie")).toBeTruthy();
    expect(deleted).toEqual([]);
  });

  // Its page wouldn't open: the review stays, a warning stands in for the link.
  it("warns instead of linking to a work whose domain is off", async () => {
    auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
    const linked = (r: MyReviewDto, href: string): MyReviewDto => ({
      ...r,
      target: { ...r.target!, href },
    });
    server.use(
      http.get(apiUrl("/reviews/me"), () =>
        HttpResponse.json([
          linked(
            review("dune", "Dune", "MEDIA", 9, "2026-10-02T00:00:00Z"),
            "/app/media/movie/1",
          ),
          linked(
            review(
              "bg3",
              "Baldur's Gate 3",
              "GAME",
              10,
              "2026-09-21T00:00:00Z",
            ),
            "/app/games/2",
          ),
        ]),
      ),
    );
    renderWithQuery(ReviewsPage, {});
    await screen.findByText("Baldur's Gate 3");

    expect(
      screen.getByRole("link", { name: /Dune/ }).getAttribute("href"),
    ).toBe("/app/media/movie/1");
    expect(screen.queryByRole("link", { name: /Baldur/ })).toBe(null);
    expect(
      screen.getByRole("img", {
        name: m.common_work_domain_off({ domain: m.common_Games() }),
      }),
    ).toBeTruthy();
  });
});

describe("Reviews page", () => {
  it("keeps the reviews of a rating's bar, then all of them again", async () => {
    renderWithQuery(ReviewsPage, {});
    const nine = await screen.findByRole("button", {
      name: m.reviews_distribution_bar({ count: 1, rating: "9" }),
    });

    await userEvent.click(nine);
    await waitFor(() => expect(titles()).toEqual(["Dune : Deuxième partie"]));
    await userEvent.click(nine);
    await waitFor(() => expect(titles()).toHaveLength(3));
  });

  it("turns each review into a choice while selecting", async () => {
    renderWithQuery(ReviewsPage, {});
    await screen.findByText("Oppenheimer");
    await userEvent.click(
      screen.getByRole("button", { name: m.library_select_start() }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Oppenheimer" }));

    expect(
      screen.getByRole("region", {
        name: m.reviews_selection_count({ count: 1 }),
      }),
    ).toBeTruthy();
  });
});
