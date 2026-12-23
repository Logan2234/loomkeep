<script lang="ts">
  import Snowfall from "./Snowfall.svelte";
</script>

<!-- Only where the projector points, as dust shows in its beam. -->
<div class="beam pointer-events-none absolute inset-0">
  <Snowfall count={130} />
</div>

<style>
  .beam {
    /* White on the posters, in the light theme too. */
    --flake: #fff;
    mask-image: radial-gradient(
      circle 330px at var(--beam-x, 62%) var(--beam-y, 36%),
      #000 45%,
      transparent
    );
  }
</style>
