<script lang="ts">
  import { page } from "$app/state";
  import ImportWizard from "#lib/import/ImportWizard.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import SimklConnect from "../SimklConnect.svelte";

  const code = page.url.searchParams.get("code");
  const cancelled = page.url.searchParams.get("error") === "access_denied";
</script>

{#if code}
  <ImportWizard source="simkl" autoInput={code}>
    {#snippet intro()}
      {m.settings_import_simkl_connected()}
    {/snippet}
  </ImportWizard>
{:else}
  <SimklConnect
    problem={cancelled
      ? m.settings_import_simkl_cancelled()
      : m.settings_import_simkl_missing_code()} />
{/if}
