import type { MyReviewDto, UserDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen } from "@testing-library/svelte";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ProfileReviews from "./ProfileReviews.svelte";

const review = (
  id: string,
  title: string,
  targetType: "MEDIA" | "GAME",
  visibility: "PUBLIC" | "FRIENDS" = "PUBLIC",
) =>
  ({
    id,
    targetType,
    rating: 9.5,
    text: null,
    visibility,
    target: {
      title,
      imageUrl: null,
      href: `/app/work/${id}`,
      seasonNumber: null,
      episodeNumber: null,
    },
  }) as unknown as MyReviewDto;

beforeEach(() => {
  appConfig.socialEnabled = true;
  auth.user = { enabledDomains: ["MEDIA"] } as unknown as UserDto;
});

afterEach(() => {
  auth.user = null;
});

describe("ProfileReviews", () => {
  it("shows the last three, each with who may read it", async () => {
    server.use(
      http.get(apiUrl("/reviews/me"), () =>
        HttpResponse.json([
          review("a", "Severance", "MEDIA"),
          review("b", "Shogun", "MEDIA", "FRIENDS"),
          review("c", "Andor", "MEDIA"),
          review("d", "Silo", "MEDIA"),
        ]),
      ),
    );
    renderWithQuery(ProfileReviews, {});

    const row = await screen.findByRole("link", { name: /Shogun/ });
    expect(row.getAttribute("href")).toBe("/app/work/b");
    expect(row.textContent).toContain(m.common_friends());
    expect(row.textContent).toContain("9.5");
    expect(screen.queryByText("Silo")).toBe(null);
  });

  it("keeps a review of a domain turned off, without a way into it", async () => {
    server.use(
      http.get(apiUrl("/reviews/me"), () =>
        HttpResponse.json([review("g", "Hades", "GAME")]),
      ),
    );
    renderWithQuery(ProfileReviews, {});

    expect(await screen.findByText("Hades")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Hades/ })).toBe(null);
  });
});
