<script lang="ts">
  import { getMediaExtras } from "#lib/api/client.js";
  import type { LibraryEntryDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { tonightLook, type BoxSize } from "#lib/home/sizing.js";
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Poster from "#lib/work/Poster.svelte";
  import { fade } from "svelte/transition";
  import { mediaHref, typeAndLength } from "./media";

  // Tonight's idea as its poster gives it: over the whole widget when it is
  // tall, beside the facts when it is not, in its own colours when it is wide.
  let {
    entry,
    title,
    size,
    onanother,
  }: {
    entry: LibraryEntryDto;
    title: string;
    size: BoxSize;
    /** The next idea, when there is one. */
    onanother?: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const work = $derived(entry.mediaItem);
  const look = $derived(tonightLook(size));
  const large = $derived(look === "wide");
  // A phone gives its blocks no padding: they line up with the page.
  const pad = $derived(large ? 24 : layout.compact ? 0 : 17);
  const posterHeight = $derived(
    Math.min(size.height - pad * 2, large ? 290 : 220),
  );

  // Its rating and where to watch it come from its page: they join the rest
  // once known, and the idea stands without them.
  const extrasQuery = createApiQuery(() => ({
    key: keys.media.extras(
      "tmdb",
      work.sourceId,
      auth.user?.watchRegion ?? null,
    ),
    fetch: () =>
      getMediaExtras(
        "tmdb",
        work.sourceId,
        work.type,
        auth.user?.watchRegion ?? undefined,
      ),
  }));
  const rating = $derived.by(() => {
    const ratings = extrasQuery.data?.ratings ?? [];
    return ratings.find((r) => r.source === "IMDb") ?? ratings[0];
  });
  // One of the viewer's own services first.
  const service = $derived.by(() => {
    const offers = extrasQuery.data?.watchProviders;
    if (!offers) return undefined;
    const included = [...offers.flatrate, ...offers.free, ...offers.ads];
    const mine = new Set(auth.user?.watchProviderIds ?? []);
    return included.find((p) => mine.has(p.id)) ?? included[0];
  });
  const facts = $derived<{ icon: IconName; label: string }[]>([
    { icon: "hourglass", label: typeAndLength(entry) },
    ...(rating
      ? [
          {
            icon: "star" as const,
            label: m.home_tonight_rated({
              score: rating.score,
              source: rating.source,
            }),
          },
        ]
      : []),
    ...(service
      ? [
          {
            icon: "tv" as const,
            label: m.home_tonight_on({ service: service.name }),
          },
        ]
      : []),
  ]);
</script>

{#snippet another(cls: string, words = false)}
  {#if onanother}
    <button
      type="button"
      class="group/next btn gap-2 {cls}"
      aria-label={m.home_tonight_pick_another()}
      title={words ? undefined : m.home_tonight_pick_another()}
      onclick={onanother}>
      <Icon
        name="refresh"
        class="h-4.5 w-4.5 transition-transform duration-300 group-hover/next:rotate-90 group-active/next:rotate-180 motion-reduce:transition-none" />
      {#if words}{m.home_tonight_pick_another()}{/if}
    </button>
  {/if}
{/snippet}

{#snippet list(cls: string)}
  <ul class="grid gap-1.5 text-[0.90625rem] {cls}">
    {#each facts as fact (fact.icon)}
      <li class="flex min-w-0 items-center gap-2">
        <Icon name={fact.icon} class="h-4 w-4 shrink-0 opacity-75" />
        <span class="truncate">{fact.label}</span>
      </li>
    {/each}
  </ul>
{/snippet}

{#if look === "poster"}
  <section class="relative h-full overflow-hidden rounded-[18px] bg-[#101116]">
    {#key entry.id}
      <a
        href={mediaHref(work)}
        tabindex="-1"
        aria-hidden="true"
        class="absolute inset-0 grid content-start"
        in:fade={{ duration: reduced ? 0 : 250 }}>
        <Poster src={work.coverUrl} title={work.title} alt="" caption={false} />
      </a>
    {/key}
    <div
      class="pointer-events-none absolute inset-0 bg-linear-to-b from-transparent from-20% to-[#0a0b0e]/95 to-75%">
    </div>
    <div
      class="absolute inset-x-4.25 bottom-4.25 text-[#f1efe9]"
      aria-live="polite">
      <h2 class="text-[0.90625rem] text-[#d5d6db]">{title}</h2>
      <p class="font-display line-clamp-2 text-2xl leading-7.5 font-extrabold">
        {work.title}
      </p>
      {@render list("mt-1.5 mb-3.5")}
      <div class="flex gap-2">
        <a href={mediaHref(work)} class="btn btn-primary min-w-0 flex-1">
          <span class="truncate">{m.home_tonight_open()}</span>
        </a>
        {@render another("w-11 shrink-0 bg-white/18 px-0 hover:bg-white/28")}
      </div>
    </div>
  </section>
{:else}
  <section
    class="relative isolate flex h-full overflow-hidden {large
      ? 'rounded-[18px] text-[#f1efe9]'
      : ''}"
    style:padding={`${pad}px`}
    style:gap={large ? "26px" : "18px"}>
    {#if large && work.coverUrl}
      {#key entry.id}
        <img
          src={work.coverUrl}
          alt=""
          class="absolute -inset-8 -z-1 h-[calc(100%+4rem)] w-[calc(100%+4rem)] max-w-none object-cover blur-2xl brightness-[0.42] saturate-[1.3]"
          in:fade={{ duration: reduced ? 0 : 250 }} />
      {/key}
    {/if}
    {#key entry.id}
      <a
        href={mediaHref(work)}
        tabindex="-1"
        aria-hidden="true"
        class="shrink-0 self-center overflow-hidden rounded-[13px] {large
          ? 'shadow-[0_14px_40px_rgb(0_0_0/0.5)]'
          : ''}"
        style:height={`${posterHeight}px`}
        style:width={`${(posterHeight * 2) / 3}px`}
        in:fade={{ duration: reduced ? 0 : 250 }}>
        <Poster src={work.coverUrl} title={work.title} alt="" seasonal />
      </a>
    {/key}
    <div class="min-w-0 flex-1 self-center" aria-live="polite">
      <h2 class="text-[0.9375rem] {large ? 'text-[#d5d6db]' : 'text-soft'}">
        {title}
      </h2>
      <p
        class="font-display mt-0.5 line-clamp-2 font-extrabold {large
          ? 'text-4xl leading-10'
          : 'text-[1.4rem] leading-6.5'}">
        <a href={mediaHref(work)}>{work.title}</a>
      </p>
      {@render list(large ? "mt-3.5 mb-5.5" : "mt-2.5 mb-3.5")}
      {#if large}
        <div class="flex gap-2.5">
          <a href={mediaHref(work)} class="btn btn-primary">
            {m.home_tonight_open()}
          </a>
          {@render another("w-11 bg-white/18 px-0 hover:bg-white/28")}
        </div>
      {:else}
        {@render another("btn-ghost", true)}
      {/if}
    </div>
  </section>
{/if}
