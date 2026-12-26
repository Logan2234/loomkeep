<script lang="ts">
  import { isUiV2 } from "#lib/shell/ui-version.js";

  // A letterbox hairline (DESIGN.md), fading out at both ends, centred in its
  // one-cell-thick slot. In the V2 it can name what follows.
  let { vertical = false, title }: { vertical?: boolean; title?: string } =
    $props();
</script>

{#if title?.trim() && isUiV2()}
  <div class="flex h-full w-full items-center gap-4.5">
    <h2 class="font-display min-w-0 truncate text-[1.35rem] font-bold">
      {title.trim()}
    </h2>
    <span class="bg-border h-px min-w-8 flex-1" aria-hidden="true"></span>
  </div>
{:else}
  <div
    class="flex h-full w-full items-center justify-center"
    role="separator"
    aria-orientation={vertical ? "vertical" : "horizontal"}>
    <div
      class="hairline {vertical ? 'h-full w-px' : 'h-px w-full'}"
      class:vertical>
    </div>
  </div>
{/if}

<style>
  .hairline {
    background: linear-gradient(
      to right,
      transparent,
      var(--border) 12%,
      var(--border) 88%,
      transparent
    );
  }
  .hairline.vertical {
    background: linear-gradient(
      to bottom,
      transparent,
      var(--border) 12%,
      var(--border) 88%,
      transparent
    );
  }
</style>
