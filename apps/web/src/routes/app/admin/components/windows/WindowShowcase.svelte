<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { QueryClient, QueryClientProvider } from "@tanstack/svelte-query";
  import { onDestroy, type Component } from "svelte";
  import {
    loadWindow,
    ON_THEIR_PAGE,
    WINDOWS,
    windowName,
    type WindowExample,
  } from "./examples";
  import { openSandbox } from "./sandbox";

  // Every window of the app, each one press away: what to look at when the
  // design changes. Nothing they do leaves the page (see sandbox.ts).
  let { matches }: { matches: (name: string) => boolean } = $props();

  let shown = $state.raw<{
    example: WindowExample;
    Window: Component;
    client: QueryClient;
  } | null>(null);
  let failed = $state<string | null>(null);

  let leaveSandbox = () => {};

  async function open(example: WindowExample) {
    failed = null;
    const Window = await loadWindow(example.path);
    const { answers = [], blocking } = example;
    // Before the window shows: it reads as soon as it does.
    leaveSandbox();
    leaveSandbox = openSandbox(answers, () => blocking && close());
    shown = {
      example,
      Window,
      client: new QueryClient({
        defaultOptions: { queries: { retry: false } },
      }),
    };
  }

  function close() {
    shown = null;
    leaveSandbox();
  }

  onDestroy(() => leaveSandbox());

  /** Opens a window that comes with its own button. */
  const pressed = (holder: HTMLElement) =>
    holder.querySelector<HTMLElement>("button:last-of-type")?.click();

  const groups = $derived(
    Object.entries(WINDOWS)
      .map(([title, examples]) => ({
        title,
        examples: examples.filter((e) => matches(windowName(e.path))),
      }))
      .filter(({ examples }) => examples.length > 0),
  );
  const elsewhere = $derived(
    Object.entries(ON_THEIR_PAGE)
      .map(([path, href]) => ({ name: windowName(path), href }))
      .filter(({ name }) => matches(name)),
  );

  const TILE_CLASS =
    "bg-surface hover:bg-surface-2 flex min-h-12 w-full items-center justify-between gap-2 rounded-[13px] px-3.5 py-2 text-left text-[0.9375rem] font-semibold transition-[background-color,scale] duration-150 active:scale-98";
  const GRID_CLASS =
    "grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-2";
</script>

<div class="flex flex-col gap-7">
  {#if failed}<p class="text-danger" role="alert">{failed}</p>{/if}
  {#each groups as { title, examples } (title)}
    <section>
      <h3 class="font-display mb-3 text-lg font-bold">{title}</h3>
      <ul class={GRID_CLASS}>
        {#each examples as example (example.path)}
          {@const elsewhereSized =
            (example.only === "phone" && !layout.compact) ||
            (example.only === "computer" && layout.compact)}
          <li>
            <button
              type="button"
              class={TILE_CLASS}
              onclick={() => open(example)}>
              <span class="min-w-0 truncate">{windowName(example.path)}</span>
              {#if elsewhereSized}
                <Icon
                  name={example.only === "phone" ? "smartphone" : "monitor"}
                  class="text-dim h-4.5 w-4.5 shrink-0" />
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
  {#if elsewhere.length > 0}
    <section>
      <h3 class="font-display mb-1 text-lg font-bold">
        {m.admin_components_windows_elsewhere()}
      </h3>
      <p class="text-dim mb-3 text-sm">
        {m.admin_components_windows_elsewhere_hint()}
      </p>
      <ul class={GRID_CLASS}>
        {#each elsewhere as { name, href } (name)}
          <li>
            <a {href} class={TILE_CLASS}>
              <span class="min-w-0 truncate">{name}</span>
              <Icon
                name="chevron-right"
                class="text-dim h-4.5 w-4.5 shrink-0" />
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

{#if shown}
  {#key shown}
    {@const { example, Window, client } = shown}
    <svelte:boundary
      onerror={(error) =>
        (failed = `${windowName(example.path)}: ${error instanceof Error ? error.message : String(error)}`)}>
      <QueryClientProvider {client}>
        {#if example.press}
          <div class="bg-surface mt-7 rounded-2xl p-4" {@attach pressed}>
            <Window {...example.props} />
          </div>
        {:else}
          <Window
            {...example.props}
            onclose={close}
            onClose={close}
            onCancel={close} />
        {/if}
      </QueryClientProvider>
      <!-- What went wrong is said above the list. -->
      {#snippet failed()}{/snippet}
    </svelte:boundary>
  {/key}
{/if}
