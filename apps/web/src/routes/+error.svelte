<script lang="ts">
  import { page } from "$app/state";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import ErrorTicket from "./components/ErrorTicket.svelte";

  const status = $derived(page.status);
  const isNotFound = $derived(status === 404);
  // /app is guarded by its own layout (redirects to /login when signed out),
  // so this is safe to send everyone through — logged-out users land on
  // login instead of a dead end.
  const title = $derived(
    isNotFound ? m.error_404_title() : m.error_generic_title(),
  );
  const homeHref = $derived(auth.isLoggedIn ? "/app" : "/");
</script>

<svelte:head>
  <title>{title} · {m.common_loomkeep()}</title>
</svelte:head>

{#snippet searchLink()}
  {#if isNotFound && auth.isLoggedIn}
    <a href="/app/search" class="btn btn-ghost">{m.search_title_cta()}</a>
  {/if}
{/snippet}

<main
  class="flex min-h-svh flex-col items-center justify-center px-6 py-16 text-center">
  <ErrorTicket
    {status}
    torn={!isNotFound}
    caption={isNotFound ? m.error_404_caption() : m.error_generic_caption()} />
  <h1
    class="font-display mt-12 max-w-xl text-3xl leading-[1.08] font-extrabold tracking-tight text-balance md:text-5xl">
    {title}
  </h1>
  <p class="text-soft mt-4 max-w-md text-balance">
    {isNotFound ? m.error_404_body() : m.error_generic_body()}
  </p>
  <div class="mt-8 flex flex-wrap justify-center gap-3">
    <a href={homeHref} class="btn btn-primary">{m.common_back_home()}</a>
    {@render searchLink()}
    {#if !isNotFound}
      <a
        href={page.url.pathname + page.url.search}
        data-sveltekit-reload
        class="btn btn-ghost">
        {m.common_retry()}
      </a>
    {/if}
  </div>
</main>
