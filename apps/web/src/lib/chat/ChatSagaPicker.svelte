<script lang="ts">
  import { listBookSagas } from "#lib/api/books.js";
  import { listGameSagas } from "#lib/api/games.js";
  import { keys } from "#lib/api/keys.js";
  import { listLibrarySagas } from "#lib/api/library.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { sagaChoices, type SagaChoice } from "#lib/chat/commands.js";
  import Poster from "#lib/work/Poster.svelte";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import { m } from "#lib/paraglide/messages.js";
  import { SAGA_DOMAINS, type SagaDomain } from "@loomkeep/shared/contracts";
  import ChatPicker from "./ChatPicker.svelte";

  let {
    query,
    onpick,
    oncancel,
  }: {
    /** What follows `/saga `. */
    query: string;
    onpick: (saga: SagaChoice) => void;
    oncancel: () => void;
  } = $props();

  /** Past this many works, the bar shows a share rather than each of them. */
  const SEGMENTS = 10;

  const domains = $derived(
    orderedDomains(auth.user?.domainOrder).filter(
      (d): d is SagaDomain =>
        (SAGA_DOMAINS as readonly string[]).includes(d) && isDomainEnabled(d),
    ),
  );

  const mediaQuery = createApiQuery(() => ({
    key: keys.library.sagas({}),
    fetch: () => listLibrarySagas(),
    enabled: domains.includes("MEDIA"),
  }));
  const gamesQuery = createApiQuery(() => ({
    key: keys.games.sagas({}),
    fetch: () => listGameSagas(),
    enabled: domains.includes("GAMES"),
  }));
  const booksQuery = createApiQuery(() => ({
    key: keys.books.sagas({}),
    fetch: () => listBookSagas(),
    enabled: domains.includes("BOOKS"),
  }));
  const loading = $derived(
    mediaQuery.loading || gamesQuery.loading || booksQuery.loading,
  );
  const sagas = $derived(
    sagaChoices(
      domains.map((domain) => ({
        domain,
        list:
          (domain === "MEDIA"
            ? mediaQuery.data
            : domain === "GAMES"
              ? gamesQuery.data
              : booksQuery.data) ?? undefined,
      })),
      query,
    ),
  );

  let picker = $state<{ handleKey: (event: KeyboardEvent) => boolean } | null>(
    null,
  );

  export function handleKey(event: KeyboardEvent): boolean {
    return picker?.handleKey(event) ?? false;
  }
</script>

<ChatPicker
  bind:this={picker}
  items={sagas}
  key={(saga) => `${saga.domain}:${saga.key}`}
  label={m.chat_saga_picker()}
  title={m.chat_saga_picker()}
  empty={loading ? m.common_loading() : m.chat_saga_empty()}
  {onpick}
  {oncancel}>
  {#snippet row(saga)}
    <span class="w-10 shrink-0 overflow-hidden rounded-[7px]">
      <Poster src={saga.imageUrl} title={saga.title} alt="" caption={false} />
    </span>
    <span class="min-w-0 flex-1">
      <span class="block truncate text-base font-semibold">
        {saga.title}
      </span>
      <span class="text-soft block truncate text-sm">
        {(saga.seen > 1 ? m.chat_saga_seen_many : m.chat_saga_seen_one)({
          seen: saga.seen,
          total: saga.released,
        })}
      </span>
    </span>

    <span class="flex w-28 shrink-0 gap-1" aria-hidden="true">
      {#each { length: Math.min(saga.released, SEGMENTS) } as _, i (i)}
        <i
          class="h-1.5 flex-1 rounded-full {i <
          Math.round(
            (saga.seen / saga.released) * Math.min(saga.released, SEGMENTS),
          )
            ? 'bg-btn'
            : 'in-aria-selected:bg-surface-2 bg-(--surface-2-hover)'}"></i>
      {/each}
    </span>
  {/snippet}
</ChatPicker>
