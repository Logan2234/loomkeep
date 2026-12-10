<script lang="ts">
  import { DOMAINS } from "#lib/constants/domains.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { creatorDomain, creatorInitials } from "./creator-search";

  // A person's photo, a studio's logo, a franchise's mark; initials when the
  // catalogue has no picture (Open Library answers 404 for an author without).
  let {
    hit,
    size = "md",
  }: {
    hit: {
      name: string;
      kind: "PERSON" | "STUDIO" | "FRANCHISE";
      imageUrl: string | null;
      source: "tmdb" | "igdb" | "openlibrary";
    };
    size?: "sm" | "md";
  } = $props();

  let broken = $state(false);
  $effect(() => {
    void hit.imageUrl;
    broken = false;
  });

  const box = $derived(
    size === "sm" ? "h-5 w-5 text-[0.55rem]" : "h-12 w-12 text-sm",
  );
  const shape = $derived(hit.kind === "PERSON" ? "rounded-full" : "rounded-lg");
</script>

{#if hit.kind === "FRANCHISE"}
  <span
    class="bg-surface-2 text-dim grid shrink-0 place-items-center {box} {shape}"
    aria-hidden="true">
    <Icon
      name={DOMAINS[creatorDomain(hit)].icon}
      class={size === "sm" ? "h-3 w-3" : "h-5 w-5"} />
  </span>
{:else if hit.imageUrl && !broken}
  <img
    src={hit.imageUrl}
    alt=""
    loading="lazy"
    onerror={() => (broken = true)}
    class="shrink-0 {box} {shape} {hit.kind === 'STUDIO'
      ? 'bg-white object-contain p-1'
      : 'object-cover'}" />
{:else}
  <span
    class="bg-surface-2 text-dim font-display grid shrink-0 place-items-center font-bold {box} {shape}"
    aria-hidden="true">
    {creatorInitials(hit.name)}
  </span>
{/if}
