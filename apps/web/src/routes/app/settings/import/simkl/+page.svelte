<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Banner from "#lib/ui/Banner.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { openSimkl, simklAuthorizeUrl } from "./simkl-connect";
  import SimklConnect from "./SimklConnect.svelte";

  const url = simklAuthorizeUrl();
</script>

{#if isUiV2()}
  <SimklConnect />
{:else}
  <div class="mx-auto max-w-3xl px-5 py-6 md:px-8 md:py-10">
    <PageHeader
      brand="simkl"
      title={m.settings_import_simkl_title()}
      subtitle={m.settings_import_simkl_description()}
      back="/app/settings/import" />

    {#if !url}
      <Banner variant="error">
        {m.settings_import_simkl_not_configured()}
      </Banner>
    {:else}
      <a
        href={url}
        class="btn btn-primary"
        onclick={(event) => openSimkl(event, url)}>
        {m.settings_import_simkl_button()}
      </a>
    {/if}
  </div>
{/if}
