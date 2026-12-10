<script lang="ts">
  import { page } from "$app/state";
  import FranchisePage from "#lib/creators/FranchisePage.svelte";
  import type { CreatorSource } from "@loomkeep/shared/contracts";
</script>

{#key page.params.id}
  <FranchisePage
    source={(page.params.source ?? "") as CreatorSource}
    id={page.params.id ?? ""} />
{/key}
