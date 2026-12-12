<script lang="ts">
  import type { StarterCardDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import {
    answerStarterCard,
    getStarterDeck,
    undoStarterCard,
    type StarterDomain,
  } from "#lib/api/starter.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { fireConfetti } from "#lib/onboarding/onboarding-celebration.svelte.js";
  import { successFeedback } from "#lib/native/haptics.js";
  import { m } from "#lib/paraglide/messages.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import RollingNumber from "#lib/ui/RollingNumber.svelte";
  import SwipeDeck from "#lib/ui/SwipeDeck.svelte";
  import StarterCardBack from "./StarterCardBack.svelte";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { fade, scale } from "svelte/transition";
  import {
    anotherLabel,
    kindLabel,
    moveToLabel,
    nextDomain,
    STARTER_DOMAINS,
    starterActions,
    tallied,
    tallyLabel,
    type StarterAnswer,
  } from "./starter-deck";

  let {
    initialDomain = "MEDIA",
    backdrop = false,
    aside = false,
    onfinish,
  }: {
    initialDomain?: StarterDomain;
    /** Blur the top card's cover behind the whole page. */
    backdrop?: boolean;
    /** From `md` up, tabs, progress and keys in a column beside the deck. */
    aside?: boolean;
    onfinish: () => void;
  } = $props();

  const domains = $derived(STARTER_DOMAINS.filter(isDomainEnabled));
  // svelte-ignore state_referenced_locally
  let domain = $state<StarterDomain>(initialDomain);
  let lot = $state(1);
  // Every deal is a new key, even back on a domain already played: the
  // cached lot would hand out works answered since.
  let deal = $state(0);
  // Each lot is kept as first dealt: a refetch (the window refocused) would
  // deal other works under the user's thumb.
  let cards = $state<StarterCardDto[] | null>(null);
  let dealt = $state("");
  const ZERO = { SEEN: 0, WANT: 0, SKIP: 0 };
  let tally = $state<Record<StarterAnswer, number>>({ ...ZERO });
  let added = $state<Record<StarterDomain, number>>({
    MEDIA: 0,
    GAMES: 0,
    BOOKS: 0,
  });

  // One write at a time: an undo always lands after the answer it takes back.
  let writes: Promise<unknown> = Promise.resolve();
  const queued = <T,>(write: () => Promise<T>) => {
    const next = writes.then(write, write);
    writes = next.catch(() => undefined);
    return next;
  };

  $effect.pre(() => {
    if (!domains.includes(domain) && domains.length) domain = domains[0];
  });

  const deckKey = $derived(`${domain}:${deal}`);
  const deck = createApiQuery(() => ({
    key: keys.starter.deck(domain, deal),
    // After the pending writes, or the server deals their works again.
    fetch: () => writes.then(() => getStarterDeck(domain)),
    enabled: domains.includes(domain),
  }));

  $effect(() => {
    if (deck.data && dealt !== deckKey) {
      cards = deck.data.cards;
      dealt = deckKey;
      tally = { ...ZERO };
    }
  });

  const current = $derived(dealt === deckKey ? cards : null);
  const answered = $derived(tally.SEEN + tally.WANT + tally.SKIP);
  const cover = $derived(current?.[answered]?.coverUrl ?? null);
  const actions = $derived(starterActions(domain));
  const following = $derived(nextDomain(domain, domains));

  const answer = createApiMutation(() => ({
    mutate: (args: {
      card: StarterCardDto;
      answer: StarterAnswer;
      favorite: boolean;
      // Tells the same answer given again after an undo from a double tap.
      turn: number;
    }) =>
      queued(() =>
        answerStarterCard({
          kind: args.card.kind,
          sourceId: args.card.sourceId,
          answer: args.answer,
          favorite: args.favorite,
        }),
      ),
    invalidates: invalidate.starterAnswer(),
    errorToast: true,
  }));
  const undo = createApiMutation(() => ({
    mutate: (card: StarterCardDto) =>
      queued(() =>
        undoStarterCard({ kind: card.kind, sourceId: card.sourceId }),
      ),
    invalidates: invalidate.starterAnswer(),
    errorToast: true,
  }));

  let turn = 0;

  function decide(card: StarterCardDto, action: string, held: boolean) {
    const kind = action as StarterAnswer;
    tally = tallied(tally, kind, 1);
    if (kind !== "SKIP") added[domain]++;
    answer.mutate({
      card,
      answer: kind,
      favorite: held && kind === "SEEN",
      turn: turn++,
    });
  }

  function takeBack(card: StarterCardDto, action: string) {
    const kind = action as StarterAnswer;
    tally = tallied(tally, kind, -1);
    if (kind !== "SKIP") added[domain] = Math.max(0, added[domain] - 1);
    undo.mutate(card);
  }

  function another() {
    lot++;
    deal++;
  }

  function moveTo(next: StarterDomain) {
    if (next === domain) return;
    domain = next;
    lot = 1;
    deal++;
  }

  async function finish() {
    await writes;
    onfinish();
  }

  const KEYS = { left: "←", up: "↑", right: "→", back: "⌫" };

  const coarse =
    typeof matchMedia !== "undefined" &&
    matchMedia("(pointer: coarse)").matches;

  function celebrate(node: HTMLElement) {
    if (answered === 0) return;
    successFeedback();
    if (!prefersReducedMotion()) {
      fireConfetti(node.getBoundingClientRect().top, { burst: true });
    }
  }
</script>

{#if backdrop && cover}
  <!-- The top card's cover, blurred behind the page: it shifts with each card. -->
  {#key cover}
    <div
      aria-hidden="true"
      class="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      transition:fade={{ duration: prefersReducedMotion() ? 0 : 500 }}>
      <img
        src={cover}
        alt=""
        class="h-full w-full scale-125 object-cover opacity-25 blur-3xl saturate-150" />
    </div>
  {/key}
{/if}

<div
  class="flex h-full min-h-0 flex-col {aside
    ? 'md:grid md:grid-cols-[minmax(0,1fr)_15rem] md:grid-rows-[auto_auto_1fr] md:gap-x-10'
    : ''}">
  {#if domains.length > 1}
    <div
      class="mb-3 flex gap-2 {aside ? 'md:col-start-2 md:flex-col' : ''}"
      role="tablist">
      {#each domains as d (d)}
        <button
          type="button"
          role="tab"
          aria-selected={d === domain}
          class="border-border flex flex-1 items-center justify-center gap-1.5 rounded-full border py-1.5 text-sm font-semibold transition-colors duration-150 {d ===
          domain
            ? 'bg-accent border-accent text-accent-fg'
            : 'text-dim hover:text-fg'}"
          onclick={() => moveTo(d)}>
          {DOMAINS[d].label}
          {#if added[d] > 0}
            <span class="timecode text-xs opacity-80">{added[d]}</span>
          {/if}
        </button>
      {/each}
    </div>
  {/if}

  {#if current && answered < current.length}
    <div
      class="mb-3 flex items-center gap-3 {aside
        ? 'md:col-start-2 md:row-start-2'
        : ''}">
      <div class="bg-surface-2 h-1 flex-1 overflow-hidden rounded-full">
        <div
          class="bg-accent h-full rounded-full transition-[width] duration-200 ease-out motion-reduce:transition-none"
          style:width={`${(answered / current.length) * 100}%`}>
        </div>
      </div>
      <span class="timecode text-dim text-xs">
        {String(answered).padStart(2, "0")} / {current.length}
      </span>
    </div>
  {/if}

  <div
    class="min-h-0 flex-1 {aside
      ? 'md:col-start-1 md:row-span-3 md:row-start-1'
      : ''}">
    {#if current === null}
      <div
        class="bg-surface-2 mx-auto h-full w-full animate-pulse rounded-3xl"
        aria-busy="true">
      </div>
    {:else if current.length === 0}
      <EmptyState art="projector" title={m.starter_empty_title()}>
        <p>{m.starter_empty_desc()}</p>
      </EmptyState>
    {:else}
      <SwipeDeck
        items={current}
        key={(card) => `${card.kind}:${card.sourceId}`}
        {actions}
        label={m.starter_title()}
        undoLabel={m.starter_undo()}
        ondecide={decide}
        onundo={takeBack}>
        {#snippet back(work)}
          <StarterCardBack {work} />
        {/snippet}
        {#snippet card(work)}
          <div class="bg-surface-2 relative h-full w-full">
            {#if work.coverUrl}
              <img
                src={work.coverUrl}
                alt=""
                class="h-full w-full object-cover"
                draggable="false" />
            {:else}
              <div
                class="from-accent/40 to-surface h-full w-full bg-linear-to-br">
              </div>
            {/if}
            <div
              class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 to-transparent px-5 pt-20 pb-5 text-white">
              <span
                class="mr-1.5 rounded-full bg-white/20 px-2 py-0.5 text-[0.6rem] font-bold tracking-wider uppercase">
                {kindLabel(work.kind)}
              </span>
              {#if work.year}
                <span class="timecode text-xs text-white/75">{work.year}</span>
              {/if}
              <p
                class="font-display mt-1 text-2xl leading-tight font-extrabold">
                {work.title}
              </p>
              {#if work.creator}
                <p class="text-sm text-white/75">{work.creator}</p>
              {/if}
            </div>
          </div>
        {/snippet}
        {#snippet done()}
          <div
            class="flex h-full flex-col items-center justify-center gap-5 text-center"
            in:fade={{ duration: prefersReducedMotion() ? 0 : 200 }}
            use:celebrate>
            <span class="timecode text-dim text-xs uppercase">
              {m.starter_lot({ lot, domain: DOMAINS[domain].label })}
            </span>
            <h2 class="font-display text-2xl font-extrabold">
              {m.starter_done_title()}
            </h2>
            <div class="grid w-full grid-cols-3 gap-2.5">
              {#each ["SEEN", "WANT", "SKIP"] as const as kind, i (kind)}
                <div
                  class="bg-surface rounded-2xl px-1.5 py-3.5"
                  in:scale={{
                    start: 0.95,
                    delay: i * 80,
                    duration: prefersReducedMotion() ? 0 : 250,
                  }}>
                  <span
                    class="timecode block text-3xl font-bold {kind === 'SEEN'
                      ? 'text-success'
                      : kind === 'WANT'
                        ? 'text-accent'
                        : ''}">
                    <RollingNumber value={tally[kind]} />
                  </span>
                  <span class="text-dim text-sm">
                    {tallyLabel(domain, kind)}
                  </span>
                </div>
              {/each}
            </div>
            <p class="text-dim max-w-xs text-sm">{m.starter_done_desc()}</p>
            <div class="flex w-full flex-col gap-2.5">
              <button type="button" class="btn btn-primary" onclick={another}>
                {anotherLabel(domain)}
              </button>
              {#if following}
                <button
                  type="button"
                  class="btn bg-surface hover:bg-surface-2 transition-colors duration-150"
                  onclick={() => moveTo(following)}>
                  {moveToLabel(following)}
                </button>
              {/if}
              <button
                type="button"
                class="text-dim hover:text-fg self-center text-sm underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-current"
                onclick={finish}>
                {m.starter_finish()}
              </button>
            </div>
          </div>
        {/snippet}
      </SwipeDeck>
    {/if}
  </div>

  {#if current && answered < current.length}
    {#if coarse}
      <p
        class="text-dim pt-2 text-center text-xs {aside
          ? 'md:col-start-2 md:row-start-3 md:text-left'
          : ''}">
        {m.starter_hint_touch()}
      </p>
    {:else}
      <p
        class="text-dim flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pt-3 text-xs {aside
          ? 'md:col-start-2 md:row-start-3 md:flex-col md:items-start md:justify-start md:gap-y-2.5'
          : ''}">
        <span class="inline-flex items-center gap-1">
          {@render kbd(KEYS.left)}{@render kbd(KEYS.up)}{@render kbd(
            KEYS.right,
          )}
          <span class="ml-0.5">{m.starter_hint_answer()}</span>
        </span>
        <span class="inline-flex items-center gap-1">
          {@render kbd(m.starter_key_shift())}+{@render kbd(KEYS.right)}
          <span class="ml-0.5">{m.starter_hint_favorite()}</span>
        </span>
        <span class="inline-flex items-center gap-1">
          {@render kbd(m.starter_key_space())}
          <span class="ml-0.5">{m.starter_hint_flip()}</span>
        </span>
        <span class="inline-flex items-center gap-1">
          {@render kbd(KEYS.back)}
          <span class="ml-0.5">{m.starter_hint_undo()}</span>
        </span>
      </p>
    {/if}
  {/if}
</div>

{#snippet kbd(key: string)}
  <kbd
    class="border-border bg-surface-2 text-fg inline-grid h-6 min-w-6 place-items-center rounded-md border px-1.5 font-sans text-[0.7rem] shadow-[inset_0_-2px_0_var(--color-border)]">
    {key}
  </kbd>
{/snippet}
