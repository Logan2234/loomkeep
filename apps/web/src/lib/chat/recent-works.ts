import { listBooks } from "#lib/api/books.js";
import { listGames } from "#lib/api/games.js";
import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
import { listLibrary } from "#lib/api/library.js";
import { listMusic } from "#lib/api/music.js";
import { listPodcasts } from "#lib/api/podcasts.js";
import type { MessageWorkKind } from "@loomkeep/shared/contracts";
import { Domain, type MediaType } from "@loomkeep/shared/enums";
import { workPath } from "@loomkeep/shared/rules";

const SHOWN = 12;

type Added = MessageWorkDto & { addedAt: string };

const LATEST = { sort: "added" } as const;

const LOADERS: Partial<Record<Domain, () => Promise<Added[]>>> = {
  MEDIA: async () =>
    (await listLibrary(LATEST)).items.map(({ mediaItem, createdAt }) => ({
      ...card(mediaItem, mediaItem.type),
      href: workPath({
        domain: "MEDIA",
        type: mediaItem.type satisfies MediaType,
        sourceId: mediaItem.sourceId,
      }),
      addedAt: createdAt,
    })),
  GAMES: async () =>
    (await listGames(LATEST)).items.map(({ game, createdAt }) => ({
      ...card(game, "GAME"),
      href: workPath({ domain: "GAMES", sourceId: game.sourceId }),
      addedAt: createdAt,
    })),
  BOOKS: async () =>
    (await listBooks(LATEST)).items.map(({ book, createdAt }) => ({
      ...card(book, "BOOK"),
      href: workPath({ domain: "BOOKS", sourceId: book.sourceId }),
      addedAt: createdAt,
    })),
  MUSIC: async () =>
    (await listMusic(LATEST)).items.map(({ album, createdAt }) => ({
      ...card(album, "MUSIC"),
      href: workPath({ domain: "MUSIC", sourceId: album.sourceId }),
      addedAt: createdAt,
    })),
  PODCASTS: async () =>
    (await listPodcasts(LATEST)).items.map(({ podcast, createdAt }) => ({
      ...card(podcast, "PODCAST"),
      href: workPath({ domain: "PODCASTS", sourceId: podcast.sourceId }),
      addedAt: createdAt,
    })),
};

const card = (
  item: { title: string; coverUrl: string | null; releaseYear?: number | null },
  kind: MessageWorkKind,
) => ({
  kind,
  title: item.title,
  imageUrl: item.coverUrl,
  year: item.releaseYear ?? null,
  inLibrary: true,
});

/**
 * The works added last to the viewer's libraries, every domain mixed: what a
 * command offers before anything is typed. A domain that fails is left out.
 */
export async function loadRecentWorks(
  domains: Domain[],
  kinds?: readonly MessageWorkKind[],
): Promise<MessageWorkDto[]> {
  const added = await Promise.all(
    domains.map((domain) => LOADERS[domain]?.().catch(() => []) ?? []),
  );
  return added
    .flat()
    .filter((work) => !kinds || kinds.includes(work.kind))
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    .slice(0, SHOWN)
    .map(({ addedAt: _, ...work }) => work);
}
