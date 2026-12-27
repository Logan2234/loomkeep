<script lang="ts">
  import { afterNavigate } from "$app/navigation";
  import { page } from "$app/state";
  import { m } from "#lib/paraglide/messages.js";
  import { goBack } from "#lib/shell/back-nav.svelte.js";
  import { legalLinks } from "#lib/shell/legal-links.js";
  import BrandMark from "#lib/ui/BrandMark.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Wordmark from "#lib/ui/Wordmark.svelte";
  import type { Snippet } from "svelte";
  import { contentsOf, currentSection, type Section } from "./contents";

  // Around every legal page: where it comes from, its neighbours, and its own
  // sections. The texts stay what they are, so the contents are read from them.
  // The server renders these pages: what the V1 doesn't show is only hidden.
  let { children }: { children: Snippet } = $props();

  let body = $state<HTMLElement>();
  let details = $state<HTMLDetailsElement>();
  let sections = $state.raw<Section[]>([]);
  let current = $state<string | null>(null);

  function read() {
    sections = body ? contentsOf(body) : [];
    follow();
  }

  // The transparency report's sections come with its figures.
  $effect(() => {
    if (!body) return;
    const observer = new MutationObserver(read);
    observer.observe(body, { childList: true, subtree: true });
    return () => observer.disconnect();
  });

  afterNavigate(() => {
    read();
    // Its sections get their address here, after the browser looked for it.
    if (page.url.hash)
      document
        .getElementById(decodeURIComponent(page.url.hash.slice(1)))
        ?.scrollIntoView();
  });

  function follow() {
    current = currentSection(sections);
  }

  const links = $derived(legalLinks());
  const here = $derived(page.url.pathname.replace(/\/$/, ""));
</script>

<svelte:window onscroll={follow} />

{#snippet contents()}
  <ul class="flex flex-col gap-0.5">
    {#each sections as section (section.id)}
      <li>
        <a
          href="#{section.id}"
          aria-current={current === section.id ? "true" : undefined}
          class="block rounded-[10px] px-3 py-1.5 text-[0.9375rem] transition-colors {current ===
          section.id
            ? 'bg-accent/10 text-accent font-semibold'
            : 'text-dim hover:bg-surface hover:text-fg'}"
          onclick={() => details && (details.open = false)}>
          {section.title}
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

<div class="min-h-svh">
  <header class="v2:block bg-bg/95 sticky top-0 z-20 hidden backdrop-blur-sm">
    <div class="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2.5 md:px-6">
      <a
        href="/"
        class="btn-icon"
        aria-label={m.common_back()}
        onclick={goBack}>
        <Icon name="chevron-left" class="h-5 w-5" />
      </a>
      <a
        href="/"
        class="font-display flex flex-1 items-center gap-2.5 text-lg font-extrabold">
        <BrandMark class="h-7 w-7" />
        <Wordmark />
      </a>
      <a href="/app" class="btn btn-ghost btn-sm">{m.legal_open_app()}</a>
    </div>
    <nav
      aria-label={m.legal_nav_label()}
      class="no-scrollbar border-border overflow-x-auto border-b">
      <ul class="mx-auto flex w-max max-w-6xl min-w-full gap-1 px-3 md:px-6">
        {#each links as link (link.href)}
          {@const on = link.href === here}
          <li>
            <a
              href={link.href}
              aria-current={on ? "page" : undefined}
              class="relative block px-2.5 py-2.5 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full {on
                ? 'text-fg after:bg-accent'
                : 'text-dim hover:text-fg'}">
              {link.label}
            </a>
          </li>
        {/each}
      </ul>
    </nav>
  </header>

  <div
    class="v2:mx-auto v2:max-w-6xl v2:lg:grid v2:lg:grid-cols-[16rem_minmax(0,1fr)] v2:lg:gap-6 v2:lg:px-6">
    {#if sections.length > 1}
      <nav
        aria-label={m.legal_contents()}
        class="v2:lg:block sticky top-25 hidden max-h-[calc(100svh-6.25rem)] self-start overflow-y-auto py-10">
        {@render contents()}
      </nav>
      <details
        bind:this={details}
        class="v2:max-lg:block group hidden px-5 pt-5">
        <summary
          class="bg-surface hover:bg-surface-2 flex cursor-pointer list-none items-center justify-between rounded-[14px] px-4 py-3 font-semibold transition-colors [&::-webkit-details-marker]:hidden">
          {m.legal_contents()}
          <Icon
            name="chevron-down"
            class="text-dim h-4.5 w-4.5 transition-[rotate] duration-200 group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <div class="pt-2">{@render contents()}</div>
      </details>
    {/if}
    <div bind:this={body} class="lg:col-start-2">{@render children()}</div>
  </div>
</div>
