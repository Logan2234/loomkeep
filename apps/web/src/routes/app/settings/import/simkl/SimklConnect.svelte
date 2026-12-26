<script lang="ts">
  import ImportSteps from "#lib/import/ImportSteps.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { openSimkl, simklAuthorizeUrl } from "./simkl-connect";

  // The first step of the Simkl import, and where one lands back when Simkl
  // didn't give its agreement.
  let { problem }: { problem?: string } = $props();

  const url = simklAuthorizeUrl();
  const BRINGS = [
    m.settings_import_simkl_brings_seen(),
    m.settings_import_simkl_brings_wanted(),
    m.settings_import_simkl_brings_ratings(),
  ];
</script>

<div class="mx-auto max-w-3xl px-5 py-6 md:px-8 md:py-10">
  <PageHeader
    brand="simkl"
    title={m.settings_import_simkl_title()}
    back="/app/settings/import"
    class="mb-5" />

  {#if url}
    <ImportSteps current={0} first={m.settings_import_simkl_step()} />
    {#if problem}
      <Banner variant="warning" class="mb-3.5">{problem}</Banner>
    {/if}
  {/if}

  <section class="bg-surface rounded-[20px] p-5 md:p-6.5">
    <h2 class="font-display text-xl font-bold">
      {url
        ? m.settings_import_simkl_connect_title()
        : m.settings_import_simkl_off_title()}
    </h2>
    <p class="text-soft mt-1.5 max-w-prose leading-relaxed">
      {url
        ? m.settings_import_simkl_connect_body()
        : m.settings_import_simkl_off_body()}
    </p>
    {#if url}
      <ul class="mt-4 flex flex-col gap-2">
        {#each BRINGS as line (line)}
          <li class="flex items-center gap-2.5">
            <Icon name="check" class="text-success h-4.5 w-4.5 shrink-0" />
            {line}
          </li>
        {/each}
      </ul>
      <a
        href={url}
        class="btn btn-primary mt-6"
        onclick={(event) => openSimkl(event, url)}>
        {problem ? m.common_retry() : m.settings_import_simkl_button()}
      </a>
    {:else}
      <a href="/app/settings/import" class="btn btn-ghost mt-5">
        {m.settings_import_simkl_others()}
      </a>
    {/if}
  </section>
</div>
