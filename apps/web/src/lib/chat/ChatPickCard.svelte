<script lang="ts">
  import type {
    MessagePickDto,
    MessageWorkDto,
  } from "#lib/api/generated/contracts.js";
  import { chat } from "#lib/chat/chat.svelte.js";
  import { PILE_ENTRIES } from "#lib/library/pile.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Poster from "#lib/work/Poster.svelte";
  import { DOMAINS, hasSquareCovers } from "#lib/constants/domains.js";
  import { m } from "#lib/paraglide/messages.js";

  let { pick, work }: { pick: MessagePickDto; work: MessageWorkDto } = $props();

  const square = $derived(hasSquareCovers(pick.domain));
  const works = $derived(
    pick.domain === "PODCASTS"
      ? pick.count === 1
        ? m.podcast_library_count_one({ count: pick.count })
        : m.podcast_library_count_many({ count: pick.count })
      : PILE_ENTRIES[pick.domain](pick.count),
  );
  const among = $derived(
    pick.shared
      ? pick.count === 1
        ? m.chat_pick_shared_one({ count: pick.count })
        : m.chat_pick_shared_many({ count: pick.count })
      : pick.count === 1
        ? m.chat_pick_among_one({ count: pick.count })
        : m.chat_pick_among_many({ count: pick.count }),
  );
</script>

{#if isUiV2()}
  <!-- The one drawn, face up among the others: their titles stay with the
       person who drew, whose pile it may be. -->
  <a
    href={work.href}
    class="group bg-surface-2 text-fg block w-84 max-w-full overflow-hidden rounded-[20px] p-4 text-center no-underline"
    onclick={() => chat.close()}>
    <span
      class="-mx-4 flex items-center justify-center gap-3 overflow-hidden pt-3 pb-6"
      aria-hidden="true">
      {@render back("w-17 opacity-45")}
      {@render back("w-20 opacity-75")}
      <span
        class="w-23 shrink-0 overflow-hidden rounded-[10px] shadow-[0_0_0_3px_var(--btn),0_10px_30px_rgb(0_0_0/0.4)] transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none">
        <Poster
          src={work.imageUrl}
          title={work.title}
          alt=""
          caption={false}
          {square} />
      </span>
      {@render back("w-20 opacity-75")}
      {@render back("w-17 opacity-45")}
    </span>
    <span class="text-soft block text-sm text-balance">
      {pick.shared
        ? m.chat_pick_said_shared({ works })
        : m.chat_pick_said({ works })}
    </span>
    <b
      class="font-display mt-0.5 line-clamp-2 block text-2xl leading-7 font-extrabold">
      {work.title}
    </b>
    <span
      class="bg-surface mt-4 grid h-11 place-items-center rounded-xl text-[0.9375rem] font-semibold transition-colors duration-150 group-hover:bg-(--surface-2-hover)">
      {m.chat_work_open()}
    </span>
  </a>
{:else}
  <!-- What the draw landed on, and what it was drawn among. -->
  <a
    href={work.href}
    class="border-border bg-surface text-fg hover:border-accent grid w-72 max-w-full grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3 rounded-2xl border p-2.5 no-underline transition-[border-color,transform] duration-150 hover:-translate-y-px motion-reduce:transition-none"
    onclick={() => chat.close()}>
    <span class="overflow-hidden rounded-md">
      <Poster src={work.imageUrl} title={work.title} alt="" />
    </span>
    <span class="flex min-w-0 flex-col gap-1">
      <span
        class="flex items-center gap-1 text-xs font-bold"
        style:color={DOMAINS[pick.domain].accent}>
        <Icon name={DOMAINS[pick.domain].icon} class="h-3.5 w-3.5" />
        {DOMAINS[pick.domain].label}
      </span>
      <span
        class="font-display line-clamp-2 text-[1.05rem] leading-tight font-extrabold">
        {work.title}
      </span>
      <span class="text-dim text-xs">{among}</span>
    </span>
  </a>
{/if}

{#snippet back(cls: string)}
  <span
    class="back grid shrink-0 place-items-center rounded-[10px] {square
      ? 'aspect-square'
      : 'aspect-2/3'} {cls}"
    style:--hue={DOMAINS[pick.domain].accent}>
    <Icon name={DOMAINS[pick.domain].icon} class="h-7 w-7" />
  </span>
{/snippet}

<style>
  .back {
    background: color-mix(in srgb, var(--hue) 22%, var(--surface));
    color: color-mix(in srgb, var(--hue) 70%, var(--surface));
  }
</style>
