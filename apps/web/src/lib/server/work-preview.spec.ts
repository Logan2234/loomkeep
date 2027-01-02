import * as env from "$app/env/public";
import { afterEach, describe, expect, it, vi } from "vitest";
import { workPreview } from "./work-preview";

vi.mock("$app/env/public", () => ({
  PUBLIC_SEARCH_INDEXING: "true",
  PUBLIC_API_URL: "https://api.example.org/api",
}));
vi.mock("$app/env/private", () => ({
  API_INTERNAL_URL: "http://api:3000/api",
}));

const url = new URL("https://tracker.example.org/app/media/movie/1");
const fallback = {
  title: "Site",
  description: "Tagline",
  url: url.href,
  image: "https://tracker.example.org/og.jpg",
};
const work = {
  title: "Dune",
  year: 2021,
  description: "Sand. ".repeat(60),
  imageUrl: "https://img/poster.jpg",
  wideImage: false,
};

const answering = (response: Response) => {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

describe("workPreview", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(env).PUBLIC_SEARCH_INDEXING = "true";
  });

  it("makes the work's card from what the API knows", async () => {
    const fetch = answering(Response.json(work));

    const preview = await workPreview(url, fallback);

    expect(fetch.mock.calls[0][0]).toBe(
      "http://api:3000/api/links/preview?path=%2Fapp%2Fmedia%2Fmovie%2F1",
    );
    expect(preview).toMatchObject({
      title: "Dune (2021) · Loomkeep",
      image: "https://img/poster.jpg",
      largeImage: false,
    });
    expect(preview.description.length).toBeLessThanOrEqual(201);
    expect(preview.description.endsWith("…")).toBe(true);
  });

  it("keeps the site's card for a work the API doesn't have", async () => {
    answering(new Response(null, { status: 404 }));

    await expect(workPreview(url, fallback)).resolves.toBe(fallback);
  });

  it("asks nothing on an instance kept out of search engines", async () => {
    vi.mocked(env).PUBLIC_SEARCH_INDEXING = undefined;
    const fetch = answering(Response.json(work));

    await expect(workPreview(url, fallback)).resolves.toBe(fallback);
    expect(fetch).not.toHaveBeenCalled();
  });
});
