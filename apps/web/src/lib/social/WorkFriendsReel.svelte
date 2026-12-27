<script lang="ts">
  import type { WorkFriendsDto } from "#lib/api/generated/contracts.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    pinOffsets,
    placeLabel,
    reachOf,
    reelMode,
    reelPeople,
  } from "#lib/social/work-friends.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatNumber, formatRating } from "#lib/ui/format.js";
  import type { WorkDomain } from "@loomkeep/shared/catalog";
  import { profilePath } from "@loomkeep/shared/rules";

  // Everyone on the work, the furthest first, the viewer among them. A series
  // or a book also has its whole length above, with a face where each one is.
  let { domain, data }: { domain: WorkDomain; data: WorkFriendsDto } = $props();

  const mode = $derived(reelMode(data));
  const people = $derived(
    reelPeople(domain, data, {
      name: m.common_you(),
      username: auth.user?.username ?? "",
      avatarUrl: auth.user?.avatarUrl ?? null,
    }),
  );
  const placed = $derived(
    mode === "lanes" ? [] : people.filter((p) => p.reach !== null),
  );
  const offsets = $derived(pinOffsets(placed.map((p) => p.reach ?? 0)));

  const mine = $derived(reachOf(domain, data, data.me) ?? 0);
  const total = $derived(data.seasons.reduce((sum, n) => sum + n, 0));
  const pageCount = $derived(
    people.find((p) => p.pageCount)?.pageCount ?? null,
  );

  /** How much of a season the viewer has seen, 0 to 1. */
  const seasonFill = (index: number) => {
    const before = data.seasons.slice(0, index).reduce((sum, n) => sum + n, 0);
    const seen = mine * total - before;
    return Math.min(1, Math.max(0, seen / data.seasons[index]));
  };

  // Past this many seasons, their names would run into each other.
  const NAMED_SEASONS = 10;
  const named = $derived(
    Math.max(1, Math.ceil(data.seasons.length / NAMED_SEASONS)),
  );

  let pointed = $state<string | null>(null);
  const point = (key: string | null) => () => (pointed = key);
</script>

{#if placed.length > 0}
  <div class="relative mx-4.5 mb-4 pt-11" aria-hidden="true">
    {#each placed as p, i (p.key)}
      <span
        role="presentation"
        class="absolute top-0 -translate-x-1/2 transition-[translate,scale] duration-200 ease-(--ease-pop) motion-reduce:transition-none {pointed ===
        p.key
          ? 'z-10 -translate-y-1 scale-115'
          : ''}"
        style:left={`calc(${(p.reach ?? 0) * 100}% + ${offsets[i]}px)`}
        onpointerenter={point(p.key)}
        onpointerleave={point(null)}>
        <span class="ring-surface block rounded-[10px] ring-[2.5px]">
          <Avatar seed={p.username || p.name} url={p.avatarUrl} size={34} />
        </span>
      </span>
    {/each}
    {#if mode === "episodes"}
      <div class="flex gap-1">
        {#each data.seasons as count, i (i)}
          <span
            class="bg-surface-2 h-2.5 min-w-0 overflow-hidden rounded-sm first:rounded-l-full last:rounded-r-full"
            style:flex={count}>
            <span
              class="bg-accent block h-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
              style:width="{seasonFill(i) * 100}%"></span>
          </span>
        {/each}
      </div>
      <div class="text-dim mt-1.5 flex gap-1 text-xs">
        {#each data.seasons as count, i (i)}
          <span
            class="min-w-0 text-center whitespace-nowrap"
            style:flex={count}>
            {i % named === 0
              ? m.work_friends_season_tab({ season: i + 1 })
              : ""}
          </span>
        {/each}
      </div>
    {:else}
      <div class="bg-surface-2 h-2.5 overflow-hidden rounded-full">
        <span
          class="bg-accent block h-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
          style:width="{mine * 100}%"></span>
      </div>
      <p class="text-dim mt-1.5 text-right text-xs">
        {m.work_friends_pages({ count: formatNumber(pageCount ?? 0) })}
      </p>
    {/if}
  </div>
{/if}

<ul class="-mx-2.5">
  {#each people as p (p.key)}
    <li>
      <svelte:element
        this={p.me ? "div" : "a"}
        href={p.me ? undefined : profilePath(p.username)}
        role={p.me ? "presentation" : undefined}
        class="flex items-center gap-3 rounded-[13px] px-2.5 py-2 transition-colors duration-150 {pointed ===
        p.key
          ? 'bg-surface-2'
          : ''}"
        onpointerenter={point(p.key)}
        onpointerleave={point(null)}
        onfocus={point(p.key)}
        onblur={point(null)}>
        <Avatar seed={p.username || p.name} url={p.avatarUrl} size={42} />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">{p.name}</span>
          <span class="text-dim block text-sm">{placeLabel(domain, p)}</span>
        </span>
        {#if p.rating !== null}
          <span
            class="text-accent font-display text-xl font-extrabold tabular-nums"
            aria-label={m.work_friend_rating({
              rating: formatRating(p.rating),
            })}>
            {formatRating(p.rating)}
          </span>
        {/if}
      </svelte:element>
    </li>
  {/each}
</ul>
