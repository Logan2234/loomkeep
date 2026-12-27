<script lang="ts">
  import { page } from "$app/state";
  import { m } from "#lib/paraglide/messages.js";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import type { Snippet } from "svelte";
  import LegalShell from "./LegalShell.svelte";

  let { children }: { children: Snippet } = $props();

  const hosted = isHostedInstance();
  const target = $derived(
    page.url.pathname.includes("/terms-of-service")
      ? appConfig.termsUrl
      : appConfig.privacyUrl,
  );

  // Only the browser knows the operator's address: the web server doesn't
  // call the API.
  $effect(() => {
    if (!hosted && bootstrap.ready && target) window.location.replace(target);
  });
</script>

{#if hosted}
  <LegalShell {children} />
{:else if bootstrap.ready && !target}
  <main
    class="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
    <h1 class="font-display v2:text-3xl text-2xl font-bold">
      {isUiV2() ? m.error_404_v2_title() : m.error_404_title()}
    </h1>
    <a href="/" class="btn btn-primary">
      {isUiV2() ? m.common_back_home() : m.error_404_cta_home()}
    </a>
  </main>
{/if}
