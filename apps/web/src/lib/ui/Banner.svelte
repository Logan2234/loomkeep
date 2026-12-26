<script lang="ts">
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { Snippet } from "svelte";
  import { slide } from "svelte/transition";
  import {
    bannerRole,
    type BannerLiveMode,
    type BannerVariant,
  } from "./banner-semantics";
  import Icon from "./Icon.svelte";

  const reduced = prefersReducedMotion();

  const VARIANT_CLASSES: Record<BannerVariant, string> = {
    error: "text-fg",
    warning: "text-soft",
    info: "text-fg",
    neutral: "text-dim",
  };

  let {
    variant = "info",
    live = "auto",
    class: cls = "",
    children,
  }: {
    variant?: BannerVariant;
    live?: BannerLiveMode;
    class?: string;
    children: Snippet;
  } = $props();
</script>

<div
  in:slide|global={{ duration: reduced ? 0 : 150 }}
  role={bannerRole(variant, live)}
  aria-atomic={bannerRole(variant, live) ? "true" : undefined}
  class="bg-hover flex items-start gap-3 rounded-[14px] border border-transparent px-4 py-3 text-sm {VARIANT_CLASSES[
    variant
  ]} {cls}">
  {#if variant === "error" || variant === "warning"}
    <Icon
      name="warning"
      class="mt-0.5 h-4 w-4 shrink-0 {variant === 'error'
        ? 'text-danger'
        : 'text-accent'}" />
  {/if}
  <div class="min-w-0 flex-1">
    {@render children()}
  </div>
</div>
