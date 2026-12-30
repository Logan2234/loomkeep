<script lang="ts">
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { getStarterDeck } from "#lib/api/starter.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { STORAGE_KEYS } from "#lib/constants/storage-keys.js";
  import { m } from "#lib/paraglide/messages.js";
  import { useStarterEntry } from "#lib/starter/starter-entry.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { readStorage, writeStorage } from "#lib/ui/local-storage.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { slide } from "svelte/transition";
  import { useChecklistPanel } from "./checklist.svelte";
  import {
    STEP_CONFIG,
    stepDescription,
    stepLabel,
  } from "./onboarding-checklist";

  // The one invitation on the home page: the next thing to do, whether
  // the starter deck or a step of the checklist, the others behind a button.
  const checklist = useChecklistPanel();
  const starter = useStarterEntry();

  let postponed = $state(readStorage(STORAGE_KEYS.starterPostponed) === "true");
  const dealing = $derived(starter.offered && !postponed);
  const step = $derived(checklist.steps.find((s) => s.state === "current"));
  const total = $derived(checklist.steps.length);
  const libraryHref = $derived(
    starter.fullestDomain ? DOMAINS[starter.fullestDomain].href : "/app/search",
  );

  // The lot the page will open on: its covers are the user's own domain's,
  // and the page has nothing left to wait for.
  const deck = createApiQuery(() => ({
    key: keys.starter.deck(starter.domain ?? "", 0),
    fetch: () => getStarterDeck(starter.domain!),
    enabled: dealing && !!starter.domain,
    staleTime: Infinity,
    retry: 0,
  }));
  const covers = $derived(
    (deck.data?.cards ?? []).flatMap((card) => card.coverUrl ?? []).slice(0, 3),
  );

  function postpone() {
    postponed = true;
    writeStorage(STORAGE_KEYS.starterPostponed, "true");
  }
</script>

{#snippet featured(
  href: string,
  title: string,
  body: string,
  aside: { label: string; busy: boolean; run: () => void },
)}
  <div class="min-w-0 flex-1 basis-40">
    <p class="font-semibold md:text-lg">{title}</p>
    <p class="text-soft mt-0.5 text-[0.9375rem] leading-snug">{body}</p>
  </div>
  <div class="flex basis-full gap-2.5 md:basis-auto">
    <a {href} class="btn btn-primary flex-1 md:min-w-36">
      {m.onboarding_start()}
    </a>
    <button
      type="button"
      class="btn btn-ghost"
      disabled={aside.busy}
      onclick={aside.run}>
      {aside.label}
    </button>
  </div>
{/snippet}

{#if starter.settled && (dealing || step)}
  <section
    data-welcome-land
    data-welcome-glow
    class="bg-surface mb-6 rounded-[20px] p-4.5 md:mb-8 md:p-6">
    {#if total > 0}
      <div class="flex items-baseline justify-between gap-3">
        <h2 class="text-lg font-semibold">
          {m.gamification_premiere_seance_name()}
        </h2>
        <span class="text-soft text-[0.9375rem]">
          {m.gamification_family_count({ unlocked: checklist.done, total })}
        </span>
      </div>
      <div class="mt-3 mb-5 flex gap-1.5" aria-hidden="true">
        {#each checklist.steps as { key }, i (key)}
          <span
            class="h-1.5 flex-1 rounded-full transition-colors duration-300 {i <
            checklist.done
              ? 'bg-btn'
              : 'bg-(--rail)'}"></span>
        {/each}
      </div>
    {/if}

    <div class="flex flex-wrap items-center gap-x-5 gap-y-4">
      {#if dealing}
        <span class="flex shrink-0 pl-1.5" aria-hidden="true">
          {#each [-7, 0, 7] as tilt, i (i)}
            <span
              class="border-surface from-accent/40 to-surface-2 -ml-8 block h-23 w-15.5 overflow-hidden rounded-[10px] border-2 bg-linear-to-br shadow-lg shadow-black/30 first:ml-0"
              style:rotate={`${tilt}deg`}>
              {#if covers[i]}
                <img
                  src={covers[i]}
                  alt=""
                  decoding="async"
                  class="h-full w-full object-cover" />
              {/if}
            </span>
          {/each}
        </span>
        {@render featured(
          "/app/starter",
          m.first_steps_fill(),
          m.starter_entry_desc(),
          { label: m.common_later(), busy: false, run: postpone },
        )}
      {:else if step}
        <span
          class="bg-surface-2 text-accent grid h-12 w-12 shrink-0 place-items-center rounded-[14px]"
          aria-hidden="true">
          <Icon name={STEP_CONFIG[step.key].icon} class="h-5.5 w-5.5" />
        </span>
        {@render featured(
          STEP_CONFIG[step.key].href ?? libraryHref,
          stepLabel(step.key),
          stepDescription(step.key),
          {
            label: m.common_skip(),
            busy: checklist.busyKey !== null,
            run: () => checklist.skip(step.key),
          },
        )}
      {/if}
    </div>

    {#if total > 0}
      <button
        type="button"
        class="btn-text text-soft mt-4 gap-1.5 text-[0.9375rem]"
        aria-expanded={checklist.open}
        onclick={() => (checklist.open = !checklist.open)}>
        {m.first_steps_all()}
        <Icon
          name="chevron-down"
          class="fold-chevron h-4 w-4 {checklist.open ? 'rotate-180' : ''}" />
      </button>
      {#if checklist.open}
        <ul
          class="mt-2 grid md:grid-cols-2 md:gap-x-8"
          transition:slide={{ duration: prefersReducedMotion() ? 0 : 220 }}>
          {#if starter.offered && !dealing}
            <li>
              <a
                href="/app/starter"
                class="flex min-h-12 items-center gap-3 font-semibold">
                <span
                  class="bg-surface-2 grid h-8 w-8 shrink-0 place-items-center rounded-full">
                  <Icon name="library" class="h-4 w-4" />
                </span>
                <span class="flex-1">{m.first_steps_fill()}</span>
                <Icon name="chevron-right" class="text-dim h-4 w-4" />
              </a>
            </li>
          {/if}
          {#each checklist.steps as { key, state } (key)}
            {@const reachable = state === "current"}
            <li>
              <svelte:element
                this={reachable ? "a" : "div"}
                href={reachable
                  ? (STEP_CONFIG[key].href ?? libraryHref)
                  : undefined}
                title={state === "locked"
                  ? m.gamification_onboarding_locked()
                  : undefined}
                class="flex min-h-12 items-center gap-3 {reachable
                  ? 'font-semibold'
                  : 'text-dim'}">
                <span
                  class="grid h-8 w-8 shrink-0 place-items-center rounded-full {state ===
                  'done'
                    ? 'bg-btn text-btn-fg'
                    : 'bg-surface-2'}">
                  <Icon
                    name={state === "done"
                      ? "check"
                      : state === "skipped"
                        ? "x"
                        : STEP_CONFIG[key].icon}
                    class="h-4 w-4" />
                </span>
                <span class="flex-1">{stepLabel(key)}</span>
                {#if reachable}
                  <Icon name="chevron-right" class="text-dim h-4 w-4" />
                {/if}
              </svelte:element>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}
