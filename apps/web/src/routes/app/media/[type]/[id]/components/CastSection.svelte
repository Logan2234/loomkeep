<script lang="ts">
  import type { CastMemberDto } from "#lib/api/generated/contracts.js";
  import { m } from "#lib/paraglide/messages.js";
  import CoverFrame from "#lib/work/CoverFrame.svelte";
  import Carousel from "#lib/ui/Carousel.svelte";
  import { creatorPeek } from "#lib/creators/peek/peek.svelte.js";
  import { creatorHref } from "#lib/creators/creator-href.js";

  let { cast, source }: { cast: CastMemberDto[]; source: "tmdb" } = $props();

  const pageOf = (member: CastMemberDto) =>
    member.id ? creatorHref({ source, id: member.id }) : null;
</script>

{#snippet castCard(c: CastMemberDto, clickable: boolean)}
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

  <p
    class="mt-2 truncate text-sm font-semibold {clickable
      ? 'group-hover/cast:text-accent'
      : ''}">
    {c.name}
  </p>
  {#if c.role}
    <p class="text-dim truncate text-sm">{c.role}</p>
  {/if}
{/snippet}

{#if cast.length > 0}
  <section class="mt-0">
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
            class="group group/cast isolate block w-28 text-left">
            {@render castCard(c, true)}
          </a>
        {:else}
          <div class="w-28 shrink-0 snap-start text-left">
            {@render castCard(c, false)}
          </div>
        {/if}
      {/snippet}
    </Carousel>
  </section>
{/if}
