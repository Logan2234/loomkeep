<script lang="ts">
  // The page of a franchise (a poster) or a studio (a square logo) loading.
  import { m } from "#lib/paraglide/messages.js";
  import StageSkeleton from "#lib/work/stage/StageSkeleton.svelte";

  let { cover, backHref }: { cover: "poster" | "logo"; backHref: string } =
    $props();
</script>

<StageSkeleton
  {backHref}
  backLabel={m.common_back()}
  portrait
  actions={false}
  square={cover === "logo"} />
