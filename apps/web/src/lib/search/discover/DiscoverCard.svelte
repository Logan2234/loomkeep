<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type { DiscoverItemDto } from "#lib/api/generated/contracts.js";
  import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Poster from "#lib/work/Poster.svelte";

  let {
    item,
    tracked,
    onadd,
    class: cls = "",
  }: {
    item: DiscoverItemDto;
    tracked: boolean;
    onadd: () => void;
    class?: string;
  } = $props();

  const href = $derived(
    workPath({ domain: "MEDIA", type: item.type, sourceId: item.sourceId }),
  );
</script>

<div class="group/card relative {cls}">
  <a {href} class="block" aria-label={item.title}>
    <div
      class="card group-hover/card:border-accent overflow-hidden transition-[transform,border-color] duration-150 group-hover/card:-translate-y-0.5 motion-reduce:transition-none">
      <Poster
        src={item.coverUrl}
        title={item.title}
        alt=""
        adult={item.isAdult} />
    </div>
    <p class="mt-1.5 truncate text-sm font-semibold">{item.title}</p>
    <p class="timecode text-micro">
      {MEDIA_TYPE_LABEL[item.type]}{#if item.year}&nbsp;· {item.year}{/if}
    </p>
  </a>
  {#if item.provider}
    <span
      class="bg-surface-2 absolute top-2 left-2 h-6 w-6 overflow-hidden rounded-md shadow ring-1 ring-white/80"
      title={item.provider.name}>
      {#if item.provider.logoUrl}
        <img
          src={item.provider.logoUrl}
          alt={item.provider.name}
          class="h-full w-full object-cover"
          loading="lazy"
          decoding="async" />
      {:else}
        <span class="sr-only">{item.provider.name}</span>
      {/if}
    </span>
  {/if}
  {#if tracked}
    <span
      role="img"
      title={m.search_result_already_added()}
      aria-label={m.search_result_already_added()}
      class="bg-accent text-accent-fg absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full shadow">
      <Icon name="check" class="h-4 w-4" />
    </span>
  {:else}
    <button
      type="button"
      onclick={onadd}
      title={m.search_result_add()}
      aria-label={m.search_result_add()}
      class="bg-surface/80 absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full backdrop-blur-sm transition-opacity md:opacity-0 md:group-hover/card:opacity-100 md:focus-visible:opacity-100">
      <Icon name="plus" class="h-4 w-4" />
    </button>
  {/if}
</div>
