<script lang="ts">
  import { workPath } from "@loomkeep/shared/rules";
  import type { DiscoverItemDto } from "#lib/api/generated/contracts.js";
  import { MEDIA_TYPE_LABEL } from "#lib/constants/media-types.js";
  import { joinMeta } from "#lib/ui/format.js";
  import WorkTile from "#lib/work/WorkTile.svelte";
  import type { EntryStatus } from "@loomkeep/shared/enums";

  let {
    item,
    status,
    onadd,
    class: cls = "",
  }: {
    item: DiscoverItemDto;
    /** The viewer's status for it; undefined when they don't track it. */
    status: EntryStatus | undefined;
    onadd: () => void;
    class?: string;
  } = $props();

  const href = $derived(
    workPath({ domain: "MEDIA", type: item.type, sourceId: item.sourceId }),
  );
</script>

{#snippet provider()}
  {#if item.provider}
    <span
      class="bg-surface-2 block h-6.5 w-6.5 overflow-hidden rounded-lg shadow ring-1 ring-white/70"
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
{/snippet}

<WorkTile
  {href}
  title={item.title}
  coverUrl={item.coverUrl}
  adult={item.isAdult}
  status={status
    ? { domain: "MEDIA", status, movie: item.type === "MOVIE" }
    : null}
  meta={joinMeta(status ? null : MEDIA_TYPE_LABEL[item.type], item.year)}
  onAdd={onadd}
  badge={item.provider ? provider : undefined}
  class={cls} />
