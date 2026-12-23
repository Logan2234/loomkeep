<script lang="ts">
  import { DOMAINS } from "#lib/constants/domains.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { creatorDomain, creatorInitials } from "./creator-search";
  import type {
    CreatorSearchKind,
    CreatorSource,
  } from "@loomkeep/shared/contracts";

  // A person's photo, a studio's logo, a franchise's most rated games fanned
  // like a hand of cards, each moving its own way on the card's hover; initials when the catalogue has no picture (Open
  // Library answers 404 for an author without).
  let {
    hit,
    size = "md",
  }: {
    hit: {
      name: string;
      kind: CreatorSearchKind;
      imageUrl: string | null;
      covers?: string[];
      source: CreatorSource;
    };
    size?: "sm" | "md";
  } = $props();

  let broken = $state(false);
  let brokenCovers = $state<string[]>([]);
  $effect(() => {
    void hit.imageUrl;
    void hit.covers;
    broken = false;
    brokenCovers = [];
  });

  const covers = $derived(
    size === "md"
      ? (hit.covers ?? []).filter((url) => !brokenCovers.includes(url))
      : [],
  );
  // Most rated in front, the next two tilted behind it, either side.
  const TILTS = [0, -7, 7];

  const box = $derived(
    size === "sm" ? "h-5 w-5 text-[0.55rem]" : "h-12 w-12 text-sm",
  );
  const shape = $derived(hit.kind === "PERSON" ? "rounded-full" : "rounded-lg");
</script>

{#if hit.kind === "FRANCHISE" && covers.length > 0}
  <span class="relative shrink-0 {box}" aria-hidden="true">
    {#each [...covers].reverse() as url (url)}
      {@const tilt = TILTS[covers.indexOf(url)]}
      <img
        src={url}
        alt=""
        loading="lazy"
        onerror={() => (brokenCovers = [...brokenCovers, url])}
        class="franchise-cover"
        style:--tilt={`${tilt}deg`}
        decoding="async" />
    {/each}
  </span>
{:else if hit.kind === "FRANCHISE"}
  <span
    class="avatar-tilt bg-surface-2 text-dim grid shrink-0 place-items-center {box} {shape}"
    aria-hidden="true">
    <Icon
      name={DOMAINS[creatorDomain(hit)].icon}
      class={size === "sm" ? "h-3 w-3" : "h-5 w-5"} />
  </span>
{:else if hit.imageUrl && !broken && hit.kind === "PERSON"}
  <span class="avatar-frame shrink-0 overflow-hidden {box} {shape}">
    <img
      src={hit.imageUrl}
      alt=""
      loading="lazy"
      onerror={() => (broken = true)}
      class="person-photo h-full w-full object-cover"
      decoding="async" />
  </span>
{:else if hit.imageUrl && !broken}
  <img
    src={hit.imageUrl}
    alt=""
    loading="lazy"
    onerror={() => (broken = true)}
    class="avatar-tilt shrink-0 bg-white object-contain p-1 {box} {shape}"
    decoding="async" />
{:else}
  <span
    class="{hit.kind === 'PERSON'
      ? 'avatar-frame'
      : 'avatar-tilt'} bg-surface-2 text-dim font-display grid shrink-0 place-items-center font-bold {box} {shape}"
    aria-hidden="true">
    {creatorInitials(hit.name)}
  </span>
{/if}

<style>
  .franchise-cover {
    position: absolute;
    bottom: 0.125rem;
    left: calc(50% - 0.875rem);
    width: 1.75rem;
    height: 2.625rem;
    border-radius: 0.1875rem;
    object-fit: cover;
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 0.35),
      0 1px 3px rgb(0 0 0 / 0.4);
    transform-origin: 50% 100%;
    transform: rotate(var(--tilt));
    transition: transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .person-photo,
  .avatar-tilt {
    transition: transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .avatar-frame {
    transition: box-shadow 200ms ease;
  }

  /*
   * When the card is pointed at, each kind answers in its own box: the
   * franchise's hand opens a little further, a portrait leans in, a logo
   * tilts like a card picked up.
   */
  :global(.creator-card:focus-visible) .franchise-cover {
    transform: rotate(calc(var(--tilt) * 2));
  }

  :global(.creator-card:focus-visible) .person-photo {
    transform: scale(1.12);
  }

  :global(.creator-card:focus-visible) .avatar-frame {
    box-shadow: 0 0 0 2px var(--accent);
  }

  :global(.creator-card:focus-visible) .avatar-tilt {
    transform: rotate(-4deg) scale(1.04);
  }

  @media (hover: hover) {
    :global(.creator-card:hover) .franchise-cover {
      transform: rotate(calc(var(--tilt) * 2));
    }

    :global(.creator-card:hover) .person-photo {
      transform: scale(1.12);
    }

    :global(.creator-card:hover) .avatar-frame {
      box-shadow: 0 0 0 2px var(--accent);
    }

    :global(.creator-card:hover) .avatar-tilt {
      transform: rotate(-4deg) scale(1.04);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .franchise-cover,
    .person-photo,
    .avatar-tilt,
    .avatar-frame {
      transition: none;
    }
  }
</style>
