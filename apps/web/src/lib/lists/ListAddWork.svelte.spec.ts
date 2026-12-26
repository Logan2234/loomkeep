import type {
  UserDto,
  WorkSearchHitDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { applyUiVersion } from "#lib/shell/ui-version.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ListAddWork from "./ListAddWork.svelte";

const hit = (title: string, href: string): WorkSearchHitDto => ({
  kind: "MOVIE",
  title,
  by: null,
  imageUrl: null,
  href,
  year: 2021,
  isAdult: false,
  status: null,
});

let added: unknown[] = [];

beforeEach(() => {
  added = [];
  auth.user = { id: "u1", enabledDomains: ["MEDIA"] } as UserDto;
  server.use(
    http.get(apiUrl("/search/works"), () =>
      HttpResponse.json({
        items: [
          hit("Dune", "/app/media/movie/438631"),
          hit("Dune : Deuxième partie", "/app/media/movie/693134"),
        ],
        unavailable: [],
      }),
    ),
    http.post(apiUrl("/lists/l1/works"), async ({ request }) => {
      added.push(await request.json());
      return HttpResponse.json({ id: "i1" }, { status: 201 });
    }),
  );
});

afterEach(() => {
  applyUiVersion(false);
  auth.user = null;
});

it("adds the highlighted work, then marks it as on the list", async () => {
  const user = userEvent.setup();
  renderWithQuery(ListAddWork, {
    listId: "l1",
    inList: new Set(["/app/media/movie/438631"]),
  });

  await user.type(screen.getByRole("searchbox"), "dune");
  const options = await screen.findAllByRole("option");
  expect(within(options[0]).getByText(m.list_add_work_in_list())).toBeTruthy();

  await user.keyboard("{ArrowDown}{Enter}");

  await waitFor(() =>
    expect(added).toEqual([{ work: "/app/media/movie/693134" }]),
  );
  expect(
    await within(screen.getAllByRole("option")[1]).findByText(
      m.list_add_work_in_list(),
    ),
  ).toBeTruthy();
});

describe("in the new interface", () => {
  const album = {
    ...hit("Dummy", "/app/music/mb-1"),
    kind: "MUSIC",
  } as WorkSearchHitDto;

  beforeEach(() => {
    applyUiVersion(true);
    auth.user = { id: "u1", enabledDomains: ["MEDIA", "MUSIC"] } as UserDto;
    server.use(
      http.get(apiUrl("/search/works/recent"), () =>
        HttpResponse.json([album, hit("Arrival", "/app/media/movie/329865")]),
      ),
    );
  });

  const titles = () =>
    screen.getAllByRole("option").map((option) => option.textContent);

  it("offers the latest additions before anything is typed, one domain at will", async () => {
    const user = userEvent.setup();
    renderWithQuery(ListAddWork, { listId: "l1", inList: new Set<string>() });

    await screen.findByText(m.list_add_work_recent());
    expect(titles()).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: m.common_Music() }));
    expect(titles()).toHaveLength(1);
    expect(titles()[0]).toContain("Dummy");

    screen.getByRole("searchbox").focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(added).toEqual([{ work: "/app/music/mb-1" }]));
  });

  it("names the silent catalogues once, and asks them again", async () => {
    let asked = 0;
    server.use(
      http.get(apiUrl("/search/works"), ({ request }) => {
        const all = new URL(request.url).searchParams.get("scope") === "all";
        if (all) asked++;
        return HttpResponse.json({
          items: asked > 1 ? [album] : [hit("Dune", "/app/media/movie/1")],
          unavailable: asked > 1 ? [] : ["MUSIC"],
        });
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(ListAddWork, { listId: "l1", inList: new Set<string>() });

    await user.type(screen.getByRole("searchbox"), "dummy");
    await screen.findByText(
      m.list_add_work_silent_one({ domains: m.common_Music() }),
    );

    await user.click(screen.getByRole("button", { name: m.common_retry() }));
    expect(await screen.findByText("Dummy")).toBeTruthy();
    expect(screen.queryByRole("button", { name: m.common_retry() })).toBeNull();
  });
});
