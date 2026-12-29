import type {
  PodcastDetailDto,
  PodcastEntryDto,
  PodcastEpisodeDto,
  PodcastEpisodesDto,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { cleanup, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import PodcastEpisodes from "./PodcastEpisodes.svelte";

const DETAIL = { sourceId: "guid-1", language: "en" } as PodcastDetailDto;
const ENTRY = {
  id: "entry",
  status: "TO_LISTEN",
  episodesToListen: 0,
  episodeAlertsEnabled: false,
} as PodcastEntryDto;

const episode = (
  id: string,
  over: Partial<PodcastEpisodeDto> = {},
): PodcastEpisodeDto => ({
  id,
  title: `Title ${id}`,
  type: "FULL",
  publishedAt: "2026-12-18T15:00:00Z",
  durationSec: 3120,
  season: null,
  number: null,
  overview: null,
  url: null,
  listenCount: 0,
  favorite: false,
  lastListenedAt: null,
  ...over,
});

function setup(
  page: Partial<PodcastEpisodesDto>,
  entry: PodcastEntryDto | null = ENTRY,
) {
  const sent: { path: string; body: unknown }[] = [];
  const queries: string[] = [];

  const record = (answer: () => Response) =>
    async function ({ request }: { request: Request }) {
      sent.push({
        path: new URL(request.url).pathname.replace(/^.*\/podcasts/, ""),
        body: await request.json().catch(() => null),
      });
      return answer();
    };

  server.use(
    http.get(apiUrl("/podcasts/podcast_index/guid-1/episodes"), (info) => {
      queries.push(new URL(info.request.url).search);
      return HttpResponse.json({
        items: [],
        hasMore: false,
        total: page.items?.length ?? 0,
        next: null,
        hasOlderEpisodes: false,
        ...page,
      });
    }),
    http.post(
      apiUrl("/podcasts/episodes/listens/batch"),
      record(() =>
        HttpResponse.json({ createdIds: ["l1"], removed: [], started: true }),
      ),
    ),
    http.post(
      apiUrl("/podcasts/episodes/:id/listen-through"),
      record(() =>
        HttpResponse.json({
          createdIds: ["l1", "l2"],
          removed: [],
          started: false,
        }),
      ),
    ),
    http.post(
      apiUrl("/podcasts/episodes/listens/undo"),
      record(() => new HttpResponse(null, { status: 204 })),
    ),
    http.put(
      apiUrl("/podcasts/episodes/:id/favorite"),
      record(() => new HttpResponse(null, { status: 204 })),
    ),
    http.delete(
      apiUrl("/podcasts/episodes/:id/favorite"),
      record(() => new HttpResponse(null, { status: 500 })),
    ),
    http.patch(
      apiUrl("/podcasts/entries/entry"),
      record(() => HttpResponse.json({})),
    ),
  );
  renderWithQuery(PodcastEpisodes, {
    detail: DETAIL,
    source: "podcast_index",
    entry,
  });
  return { sent, queries };
}

const button = (name: string) => screen.findByRole("button", { name });

describe("PodcastEpisodes", () => {
  afterEach(() => {
    auth.user = null;
    for (const item of [...toast.items]) toast.dismiss(item.id);
  });

  it("marks an episode, and undoing it puts the show back to listen", async () => {
    const { sent } = setup({ items: [episode("a")] });

    await userEvent.click(
      await button(m.podcast_episode_mark_named({ title: "Title a" })),
    );
    await waitFor(() => expect(toast.items).toHaveLength(1));
    expect(toast.items[0].message).toBe(m.podcast_listens_marked_one());

    toast.selectAction(toast.items[0].id);
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent).toEqual([
      {
        path: "/episodes/listens/batch",
        body: { action: "listen", episodeIds: ["a"] },
      },
      {
        path: "/episodes/listens/undo",
        body: { deleteListenIds: ["l1"], restore: [] },
      },
      {
        path: "/entries/entry",
        body: { status: "TO_LISTEN", startedAt: null },
      },
    ]);
  });

  it("marks everything up to an episode from its details", async () => {
    const { sent } = setup({
      items: [episode("a", { overview: "About it." })],
    });

    await userEvent.click(await button("Title a"));
    expect(screen.getByText("About it.")).toBeTruthy();
    await userEvent.click(await button(m.podcast_episode_listen_through()));

    await waitFor(() =>
      expect(toast.items[0]?.message).toBe(
        m.podcast_listens_marked_many({ count: 2 }),
      ),
    );
    expect(sent[0].path).toBe("/episodes/a/listen-through");
  });

  it("marks the picked episodes together", async () => {
    const { sent } = setup({ items: [episode("a"), episode("b")] });

    await userEvent.click(await button(m.common_select()));

    for (const title of ["Title a", "Title b"]) {
      await userEvent.click(
        screen.getByRole("checkbox", {
          name: m.podcast_episode_select({ title }),
        }),
      );
    }

    await userEvent.click(await button(m.podcast_episode_mark()));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toEqual({
      action: "listen",
      episodeIds: ["a", "b"],
    });
    // The selection is over once done.
    expect(await button(m.common_select())).toBeTruthy();
  });

  it("offers what to hear next, and says how much waits", async () => {
    setup(
      { items: [episode("a")], next: episode("a") },
      { ...ENTRY, status: "LISTENING", episodesToListen: 3 },
    );

    expect(await screen.findByText(m.media_episode_next())).toBeTruthy();
    expect(
      screen.getByText(m.podcast_to_listen_many({ count: 3 })),
    ).toBeTruthy();
  });

  it("turns a show's alerts on, unless no summary would carry them", async () => {
    auth.user = { notifyEmail: "WEEKLY", notifyPush: "DISABLED" } as UserDto;
    const { sent } = setup({ items: [episode("a")] });

    await userEvent.click(await button(m.work_notify_me()));
    await waitFor(() =>
      expect(sent).toEqual([
        { path: "/entries/entry", body: { episodeAlertsEnabled: true } },
      ]),
    );
    cleanup();

    auth.user = { notifyEmail: "DISABLED", notifyPush: "DISABLED" } as UserDto;
    setup({ items: [episode("a")] });
    expect(
      ((await button(m.work_notify_me())) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("stars an episode at once, and puts the star back when it can't be removed", async () => {
    const { sent, queries } = setup({
      items: [episode("a"), episode("b", { favorite: true })],
    });
    const star = (title: string) => button(m.music_star_track({ title }));
    const pressed = async (title: string) =>
      (await star(title)).getAttribute("aria-pressed");

    await userEvent.click(await star("Title a"));
    expect(await pressed("Title a")).toBe("true");
    await waitFor(() => expect(sent[0]?.path).toBe("/episodes/a/favorite"));

    await userEvent.click(await star("Title b"));
    await waitFor(() => expect(toast.items).toHaveLength(1));
    expect(await pressed("Title b")).toBe("true");

    await userEvent.click(await button(m.common_favorites()));
    await waitFor(() => expect(queries.at(-1)).toContain("favorite=true"));
  });

  it("asks the server for the unheard ones only", async () => {
    const { queries } = setup({ items: [episode("a")] });

    await userEvent.click(await button(m.podcast_episodes_unheard()));
    await waitFor(() => expect(queries.at(-1)).toContain("unheard=true"));
  });

  it("shows the episodes of a show not followed, without a tick", async () => {
    setup({ items: [episode("a")] }, null);

    expect(await screen.findByText(m.podcast_episodes_add_hint())).toBeTruthy();
    expect(
      screen.queryByRole("button", {
        name: m.podcast_episode_mark_named({ title: "Title a" }),
      }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: m.music_star_track({ title: "Title a" }),
      }),
    ).toBeNull();
  });
});
