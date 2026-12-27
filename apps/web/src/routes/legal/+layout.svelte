<script lang="ts">
  import { page } from "$app/state";
  import { m } from "#lib/paraglide/messages.js";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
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
    <h1 class="font-display text-3xl font-bold">
      {m.error_404_title()}
    </h1>
    <a href="/" class="btn btn-primary">
      {m.common_back_home()}
    </a>
  </main>
{/if}
