<script lang="ts">
  import type { CastMemberDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Carousel from "#lib/ui/Carousel.svelte";
  import { creatorPeek } from "#lib/creators/peek/peek.svelte.js";
  import { creatorHref } from "#lib/creators/creator-href.js";

  let { cast, source }: { cast: CastMemberDto[]; source: "tmdb" } = $props();

  const pageOf = (member: CastMemberDto) =>
    member.id ? creatorHref({ source, id: member.id }) : null;

  const v2 = isUiV2();
</script>

{#snippet castCard(c: CastMemberDto, clickable: boolean)}
  {#if v2}
    <div data-creator-portrait>
      <CoverFrame src={clickable ? c.photoUrl : null}>
        <div class="bg-surface-2 aspect-2/3 w-full">
          {#if c.photoUrl}
            <img
              src={c.photoUrl}
              alt={c.name}
              loading="lazy"
              class="h-full w-full object-cover"
              decoding="async" />
          {/if}
        </div>
      </CoverFrame>
    </div>
  {:else}
    <div
      data-creator-portrait
      class="bg-surface-2 aspect-2/3 w-full overflow-hidden rounded-lg border border-transparent {clickable
        ? 'group-hover/cast:border-accent transition-colors'
        : ''}">
      {#if c.photoUrl}
        <img
          src={c.photoUrl}
          alt={c.name}
          loading="lazy"
          class="h-full w-full object-cover"
          decoding="async" />
      {/if}
    </div>
  {/if}
  <p
    class="v2:mt-2 v2:text-sm mt-1.5 truncate text-xs font-semibold {clickable
      ? 'group-hover/cast:text-accent'
      : ''}">
    {c.name}
  </p>
  {#if c.role}
    <p class="text-dim text-micro v2:text-sm truncate">{c.role}</p>
  {/if}
{/snippet}

{#if cast.length > 0}
  <section class="v2:mt-0 mt-10">
    <h2 class="font-display mb-3 text-xl font-bold">{m.media_cast()}</h2>
    <Carousel
      items={cast}
      keyOf={(c) => c.name + (c.role ?? "")}
      label={m.media_cast()}
      gap="gap-3">
      {#snippet card(c)}
        {@const href = pageOf(c)}
        {#if href}
          <a
            {href}
            use:creatorPeek={{
              ref: { source, id: c.id!, name: c.name },
              role: c.role,
              photoUrl: c.photoUrl,
            }}
            class="group group/cast v2:w-28 v2:text-left isolate block w-24 text-center">
            {@render castCard(c, true)}
          </a>
        {:else}
          <div
            class="v2:w-28 v2:text-left w-24 shrink-0 snap-start text-center">
            {@render castCard(c, false)}
          </div>
        {/if}
      {/snippet}
    </Carousel>
  </section>
{/if}
