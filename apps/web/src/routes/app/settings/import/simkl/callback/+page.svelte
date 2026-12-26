<script lang="ts">
  import { page } from "$app/state";
  import Banner from "#lib/ui/Banner.svelte";
  import ImportWizard from "#lib/import/ImportWizard.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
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
{:else if isUiV2()}
  <SimklConnect
    problem={cancelled
      ? m.settings_import_simkl_cancelled_v2()
      : m.settings_import_simkl_missing_code()} />
{:else}
  <div class="mx-auto max-w-3xl px-5 py-6 md:px-8 md:py-10">
    <PageHeader
      brand="simkl"
      title={m.settings_import_simkl_title()}
      back="/app/settings/import" />

    <Banner variant="error">
      {cancelled
        ? m.settings_import_simkl_cancelled()
        : m.settings_import_simkl_missing_code()}
    </Banner>
    <a href="/app/settings/import/simkl" class="btn btn-primary mt-4">
      {m.common_retry()}
    </a>
  </div>
{/if}
