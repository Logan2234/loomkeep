<script lang="ts">
  import { pendingPoster } from "#lib/share/shared-poster.svelte.js";
  import StageSkeleton from "#lib/work/stage/StageSkeleton.svelte";

  let {
    backHref,
    backLabel,
    cover = false,
    square = false,
  }: {
    backHref: string;
    backLabel: string;
    /** The work has no backdrop: its cover is the picture. */
    cover?: boolean;
    square?: boolean;
  } = $props();
</script>

<StageSkeleton
  {backHref}
  {backLabel}
  imageUrl={pendingPoster.src}
  {cover}
  {square} />
