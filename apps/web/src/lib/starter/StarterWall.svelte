<script lang="ts">
  import { isCoarsePointer } from "#lib/ui/pointer.js";
  import {
    STARTER_DOMAINS,
    type StarterDomain,
  } from "@loomkeep/shared/catalog";
  import type { StarterCardDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import {
    answerStarterCard,
    finishStarterLot,
    getStarterDeck,
    undoStarterCard,
  } from "#lib/api/starter.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { fireConfetti } from "#lib/onboarding/onboarding-celebration.svelte.js";
  import { successFeedback } from "#lib/native/haptics.js";
  import { m } from "#lib/paraglide/messages.js";
  import { deckSoundOn, playChime, setDeckSound } from "#lib/ui/deck-sound.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import KeyCap from "#lib/ui/KeyCap.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import RollingNumber from "#lib/ui/RollingNumber.svelte";
  import SwipeDeck from "#lib/ui/SwipeDeck.svelte";
  import { flyTo } from "./fly-to";
  import { posterTint } from "./poster-tint";
  import StarterCardBack from "./StarterCardBack.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import StarterShuffle from "./StarterShuffle.svelte";
  import StarterTierUp from "./StarterTierUp.svelte";
  import { isDomainEnabled } from "#lib/work/domain-availability.js";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { onDestroy } from "svelte";
  import { fade, scale } from "svelte/transition";
  import {
    kindLabel,
    moveToLabel,
    nextDomain,
    nextTierLot,
    rankLabel,
    starterActions,
    tallyLabel,
    tierLabel,
    tierOf,
    type StarterAnswer,
    type StarterTier,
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

  const v2 = isUiV2();
  const domains = $derived(STARTER_DOMAINS.filter(isDomainEnabled));
  // svelte-ignore state_referenced_locally
  let domain = $state<StarterDomain>(initialDomain);
  // Every deal is a new key, even back on a domain already played: the
  // cached lot would hand out works answered since.
  let deal = $state(0);
  // Each lot is kept as first dealt: a refetch (the window refocused) would
  // deal other works under the user's thumb.
  let cards = $state<StarterCardDto[] | null>(null);
  let dealt = $state("");
  let answers = $state<{ card: StarterCardDto; kind: StarterAnswer }[]>([]);
  // Lots of the domain played to the end before this one, as dealt.
  let lotsBefore = $state(0);
  let shuffling = $state(false);
  let tint = $state<string | null>(null);
  let tabs = $state<Partial<Record<StarterDomain, HTMLElement>>>({});
  // Bumped as a "+1" lands on a tab, to bounce its count.
  let landed = $state<Record<StarterDomain, number>>({
    MEDIA: 0,
    GAMES: 0,
    BOOKS: 0,
    MUSIC: 0,
  });
  let added = $state<Record<StarterDomain, number>>({
    MEDIA: 0,
    GAMES: 0,
    BOOKS: 0,
    MUSIC: 0,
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
    // A lot is dealt once: a refetch would be thrown away.
    staleTime: Infinity,
  }));

  $effect(() => {
    if (deck.data && dealt !== deckKey) {
      cards = deck.data.cards;
      lotsBefore = deck.data.lotsFinished;
      dealt = deckKey;
      answers = [];
      crowned = false;
    }
  });

  const current = $derived(dealt === deckKey ? cards : null);
  const answered = $derived(answers.length);
  const tally = $derived({
    SEEN: answers.filter((a) => a.kind === "SEEN").length,
    WANT: answers.filter((a) => a.kind === "WANT").length,
    SKIP: answers.filter((a) => a.kind === "SKIP").length,
  });
  const cover = $derived(current?.[answered]?.coverUrl ?? null);
  const lot = $derived(lotsBefore + 1);
  const tier = $derived(tierOf(lot));
  // What finishing this lot earns: the frame the next one wears.
  const earned = $derived(tierOf(lot + 1));
  const nextTier = $derived(nextTierLot(lot + 1));
  const tierUp = $derived(earned !== null && earned !== tier);
  let crowned = $state(false);
  // A platinum card rings once, the first time the mouse comes over it.
  const rung = new Set<string>();

  function ring(work: StarterCardDto, event: PointerEvent) {
    const id = `${work.kind}:${work.sourceId}`;
    if (event.pointerType !== "mouse" || rung.has(id)) return;
    rung.add(id);
    playChime();
  }

  $effect(() => {
    const url = cover;
    if (!url) return;
    void posterTint(url).then((found) => {
      if (url === cover) tint = found;
    });
  });

  // A lot played to the end counts toward the domain's next frame.
  let counted = "";
  $effect(() => {
    if (current?.length && answered === current.length && counted !== dealt) {
      counted = dealt;
      lotFinished.mutate(domain);
    }
  });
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

  const queryClient = useQueryClient();
  // Its works were answered since: the next visit deals again.
  onDestroy(() => queryClient.removeQueries({ queryKey: keys.starter.all() }));
  const lotFinished = createApiMutation(() => ({
    mutate: (d: StarterDomain) => queued(() => finishStarterLot(d)),
    // Books and games are slow to deal: the next lot is fetched while the
    // recap shows, once the lot is counted so it wears the right frame.
    onSuccess: (_, d) => {
      if (d !== domain) return;
      void queryClient.prefetchQuery({
        queryKey: keys.starter.deck(d, deal + 1),
        queryFn: () => writes.then(() => getStarterDeck(d)),
      });
    },
  }));

  let turn = 0;

  function decide(
    card: StarterCardDto,
    action: string,
    held: boolean,
    from: DOMRect | null,
  ) {
    const kind = action as StarterAnswer;
    answers = [...answers, { card, kind }];
    if (kind !== "SKIP") {
      added[domain]++;
      const tab = tabs[domain];
      const d = domain;
      if (from && tab) void flyTo(from, tab, "+1").then(() => landed[d]++);
    }
    answer.mutate({
      card,
      answer: kind,
      favorite: held && kind === "SEEN",
      turn: turn++,
    });
  }

  function takeBack(card: StarterCardDto, action: string) {
    const kind = action as StarterAnswer;
    answers = answers.slice(0, -1);
    if (kind !== "SKIP") added[domain] = Math.max(0, added[domain] - 1);
    undo.mutate(card);
  }

  function another() {
    shuffling = true;
    deal++;
  }

  function moveTo(next: StarterDomain) {
    if (next === domain) return;
    domain = next;
    deal++;
  }

  const FRAME: Record<StarterTier, string> = {
    bronze: "bg-[#C98A4B]",
    silver: "bg-[#CBD3DE]",
    gold: "bg-[#F5C84A]",
    platinum: "platinum",
  };

  let sound = $state(deckSoundOn());

  function toggleSound() {
    sound = !sound;
    setDeckSound(sound);
  }

  async function finish() {
    await writes;
    onfinish();
  }

  const KEYS = { left: "←", up: "↑", right: "→", back: "⌫" };

  function nextTierHint(at: number): string {
    const next = tierOf(at);
    if (next === "platinum") return m.starter_next_platinum({ lot: at });
    if (next === "gold") return m.starter_next_gold({ lot: at });
    if (next === "silver") return m.starter_next_silver({ lot: at });
    return m.starter_next_bronze({ lot: at });
  }

  const coarse = isCoarsePointer();

  /** "Movie, 2024". */
  const workLine = (work: StarterCardDto) =>
    [kindLabel(work.kind), work.year].filter(Boolean).join(", ");
  /** How far a cover of the recap is from the middle of its fan. */
  const fan = (index: number) => index - (answers.length - 1) / 2;
  const recap = $derived(
    `${tally.SEEN} ${tallyLabel(domain, "SEEN")}, ${tally.WANT} ${tallyLabel(domain, "WANT")}.`,
  );
  const HINTS = [
    {
      keys: [KEYS.left, KEYS.up, KEYS.right],
      what: () =>
        [answerLabel("SKIP"), answerLabel("WANT"), answerLabel("SEEN")]
          .map((label, i) => (i ? label.toLowerCase() : label))
          .join(", "),
    },
    {
      keys: [m.starter_key_shift(), KEYS.right],
      what: () => `${answerLabel("SEEN")}, ${m.starter_hint_favorite()}`,
    },
    { keys: [m.starter_key_space()], what: m.starter_hint_flip_v2 },
    { keys: [KEYS.back], what: m.common_undo },
  ];
  const answerLabel = (id: StarterAnswer) =>
    actions.find((action) => action.id === id)!.label;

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
  style:--deck-tint={tint ?? undefined}
  class="flex h-full min-h-0 flex-col {aside
    ? v2
      ? 'md:grid md:grid-cols-[minmax(0,1fr)_minmax(15rem,0.85fr)] md:grid-rows-[auto_auto_auto_1fr] md:gap-x-12'
      : 'md:grid md:grid-cols-[minmax(0,1fr)_15rem] md:grid-rows-[auto_auto_1fr] md:gap-x-10'
    : ''}">
  {#if v2 && aside && current?.[answered]}
    <!-- Beside the card rather than over it: a cover already bears its title. -->
    {@const work = current[answered]}
    {#key work.sourceId}
      <div
        class="mb-6 hidden md:col-start-2 md:row-start-1 md:block"
        in:fade={{ duration: prefersReducedMotion() ? 0 : 200 }}>
        <p class="text-soft">{workLine(work)}</p>
        <h2
          class="font-display mt-1 text-3xl leading-tight font-bold text-balance xl:text-4xl">
          {work.title}
        </h2>
        {#if work.creator}<p class="text-soft mt-1.5">{work.creator}</p>{/if}
      </div>
    {/key}
  {/if}
  {#if domains.length > 1}
    <div
      class="mb-3 flex justify-center gap-2 {aside
        ? v2
          ? 'md:bg-surface/70 md:col-start-2 md:row-start-3 md:flex-col md:justify-start md:gap-0 md:rounded-2xl md:p-1'
          : 'md:col-start-2 md:flex-col md:justify-start'
        : ''}"
      role="tablist">
      {#each domains as d (d)}
        <button
          bind:this={tabs[d]}
          type="button"
          role="tab"
          aria-selected={d === domain}
          title={DOMAINS[d].label}
          class="border-border v2:rounded-[11px] v2:border-transparent v2:px-3.5 v2:py-2 v2:text-[0.9375rem] flex items-center justify-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors duration-150 {aside
            ? 'v2:md:min-h-11.5 v2:md:gap-3 v2:md:text-base md:justify-start'
            : ''} {d === domain
            ? 'bg-accent border-accent text-accent-fg v2:bg-fg v2:text-bg'
            : `text-dim v2:bg-surface-2 v2:text-soft hover:text-fg ${aside ? 'v2:md:bg-transparent v2:md:hover:bg-surface-2' : ''}`}"
          onclick={() => moveTo(d)}>
          <span
            class="contents"
            style:color={v2 && d !== domain ? DOMAINS[d].accent : undefined}>
            <Icon name={DOMAINS[d].icon} class="h-4 w-4" />
          </span>
          <!-- The onboarding's side column has room for the name. -->
          <!-- A phone has room for three names, or the current one's. -->
          <span
            class={aside && !v2
              ? "max-md:sr-only"
              : v2 && (domains.length < 4 || d === domain)
                ? aside
                  ? "md:flex-1 md:text-left"
                  : ""
                : v2 && aside
                  ? "max-md:sr-only md:flex-1 md:text-left"
                  : "sr-only"}>
            {DOMAINS[d].label}
          </span>
          {#if added[d] > 0}
            {#key landed[d]}
              <span class="tab-count timecode v2:text-sm text-xs text-current">
                {added[d]}
              </span>
            {/key}
          {/if}
        </button>
      {/each}
    </div>
  {/if}

  {#if current && answered < current.length}
    <div
      class="mb-3 flex items-center gap-3 {aside
        ? 'v2:md:mb-6 md:col-start-2 md:row-start-2'
        : ''}">
      <div
        class="bg-surface-2 v2:h-1.5 v2:bg-fg/12 h-1 flex-1 overflow-hidden rounded-full">
        <div
          class="bg-accent h-full rounded-full transition-[width,background-color,box-shadow] duration-300 ease-out motion-reduce:transition-none"
          style:width={`${(answered / current.length) * 100}%`}
          style:background-color={tint ?? undefined}
          style:box-shadow={tint ? `0 0 12px ${tint}` : undefined}>
        </div>
      </div>
      <span class="timecode text-dim v2:text-soft v2:text-sm text-xs">
        {v2
          ? m.starter_progress({ count: answered, total: current.length })
          : `${String(answered).padStart(2, "0")} / ${current.length}`}
      </span>
      <button
        type="button"
        class="text-dim hover:text-fg -m-1.5 grid h-7 w-7 place-items-center rounded-full transition-colors duration-150"
        aria-pressed={sound}
        aria-label={sound ? m.starter_sound_off() : m.starter_sound_on()}
        title={sound ? m.starter_sound_off() : m.starter_sound_on()}
        onclick={toggleSound}>
        <Icon name={sound ? "volume" : "volume-off"} class="h-4 w-4" />
      </button>
    </div>
  {/if}

  <div
    class="min-h-0 flex-1 {aside
      ? `md:col-start-1 md:row-start-1 ${v2 ? 'md:row-span-4' : 'md:row-span-3'}`
      : ''}">
    {#if shuffling}
      <StarterShuffle ondone={() => (shuffling = false)} />
    {:else if current === null && deck.error}
      <QueryErrorBanner
        message={deck.error}
        queryKey={keys.starter.deck(domain, deal)} />
    {:else if current === null}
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
        foil={tier === "platinum"}
        ondecide={decide}
        onundo={takeBack}>
        {#snippet back(work)}
          <StarterCardBack {work} />
        {/snippet}
        {#snippet card(work)}
          <div
            class="bg-surface-2 relative h-full w-full {tier
              ? `rounded-3xl p-1 ${FRAME[tier]}`
              : ''}"
            role="presentation"
            onpointerenter={tier === "platinum"
              ? (event) => ring(work, event)
              : undefined}>
            {#if work.coverUrl}
              <img
                src={work.coverUrl}
                alt=""
                class="h-full w-full {work.kind === 'ALBUM'
                  ? 'object-contain object-top'
                  : 'object-cover'} {tier ? 'rounded-[1.25rem]' : ''}"
                draggable="false" />
            {:else}
              <div
                class="from-accent/40 to-surface h-full w-full bg-linear-to-br {tier
                  ? 'rounded-[1.25rem]'
                  : ''}">
              </div>
            {/if}
            {#if tier === "platinum"}
              <span aria-hidden="true" class="sheen"></span>
            {/if}
            {#if tier}
              <span
                class="timecode absolute top-3.5 left-3.5 rounded-full px-2 py-0.5 text-[0.65rem] font-bold tracking-wider text-black uppercase {FRAME[
                  tier
                ]}">
                {tierLabel(tier)}
              </span>
            {/if}
            {#if !v2}
              <div
                class="absolute inset-x-0 bottom-0 rounded-b-3xl bg-linear-to-t from-black/85 to-transparent px-5 pt-20 pb-5 text-white">
                <span
                  class="mr-1.5 rounded-full bg-white/20 px-2 py-0.5 text-[0.6rem] font-bold tracking-wider uppercase">
                  {kindLabel(work.kind)}
                </span>
                {#if work.year}
                  <span class="timecode text-xs text-white/75">
                    {work.year}
                  </span>
                {/if}
                <p
                  class="font-display mt-1 text-2xl leading-tight font-extrabold">
                  {work.title}
                </p>
                {#if work.creator}
                  <p class="text-sm text-white/75">{work.creator}</p>
                {/if}
              </div>
            {/if}
          </div>
        {/snippet}
        {#snippet caption(work)}
          {#if v2}
            <div class="pt-4 text-center {aside ? 'md:hidden' : ''}">
              <p
                class="font-display truncate text-xl leading-tight font-bold md:text-2xl">
                {work.title}
              </p>
              <p class="text-soft truncate text-[0.9375rem]">
                {[workLine(work), work.creator].filter(Boolean).join(", ")}
              </p>
            </div>
          {/if}
        {/snippet}
        {#snippet done()}
          {#if tierUp && earned && !crowned}
            <StarterTierUp
              cover={answers.at(-1)?.card.coverUrl ?? null}
              tier={earned}
              frame={FRAME[earned]}
              label={tierLabel(earned)}
              rank={rankLabel(domain, earned)}
              ondone={() => (crowned = true)} />
          {:else}
            <div
              class="flex h-full flex-col items-center justify-center-safe gap-4 overflow-y-auto text-center"
              in:fade={{ duration: prefersReducedMotion() ? 0 : 200 }}
              use:celebrate>
              <span
                class="timecode text-dim v2:text-sm v2:normal-case text-xs uppercase">
                {m.starter_lot({ lot, domain: DOMAINS[domain].label })}
              </span>
              <!-- The lot on a strip of film, frame by frame; in the new
                   interface, fanned out, whatever the domain. -->
              <div
                class={v2
                  ? "w-full max-w-xl px-1 pt-2 pb-7"
                  : "film relative w-full rounded-lg px-2 py-3.5"}>
                <div class="v2:md:gap-1.5 grid grid-cols-10 gap-1">
                  {#each answers as { card, kind }, i (`${card.kind}:${card.sourceId}`)}
                    <div
                      class="frame bg-surface-2 v2:rounded-md relative aspect-[2/3] rounded-sm"
                      class:skipped={kind === "SKIP"}
                      style:animation-delay={`${i * 90}ms`}
                      style:rotate={v2 ? `${fan(i) * 1.6}deg` : undefined}
                      style:margin-top={v2
                        ? `${fan(i) ** 2 * 0.055}rem`
                        : undefined}>
                      {#if card.coverUrl}
                        <img
                          src={card.coverUrl}
                          alt=""
                          class="v2:rounded-md h-full w-full rounded-sm object-cover" />
                      {/if}
                      {#if v2 && kind !== "SKIP"}
                        <span
                          class="text-bg absolute -right-1 -bottom-1.5 grid h-4.5 w-4.5 place-items-center rounded-full md:h-5.5 md:w-5.5 {kind ===
                          'SEEN'
                            ? 'bg-success'
                            : 'bg-btn'}">
                          <Icon
                            name={kind === "SEEN" ? "check" : "hourglass"}
                            class="h-2.5 w-2.5 md:h-3 md:w-3" />
                        </span>
                      {:else if kind === "WANT"}
                        <span
                          class="text-accent absolute right-0.5 bottom-0.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-black/70">
                          <Icon name="hourglass" class="h-2.5 w-2.5" />
                        </span>
                      {/if}
                    </div>
                  {/each}
                </div>
              </div>
              <div class="flex flex-col items-center gap-1">
                {#if earned}
                  <span
                    class="timecode rounded-full px-2 py-0.5 text-[0.65rem] font-bold tracking-wider text-black uppercase {FRAME[
                      earned
                    ]}">
                    {tierLabel(earned)}
                  </span>
                {/if}
                <h2 class="font-display text-2xl font-extrabold">
                  {earned ? rankLabel(domain, earned) : m.starter_done_title()}
                </h2>
                {#if v2}
                  <p class="text-soft">
                    {recap}{nextTier ? ` ${nextTierHint(nextTier)}.` : ""}
                  </p>
                {:else if nextTier}
                  <span class="timecode text-dim text-xs uppercase">
                    {nextTierHint(nextTier)}
                  </span>
                {/if}
              </div>
              {#if !v2}
                <div class="grid w-full grid-cols-3 gap-2.5">
                  {#each ["SEEN", "WANT", "SKIP"] as const as kind, i (kind)}
                    <div
                      class="bg-surface rounded-2xl px-1.5 py-3"
                      in:scale={{
                        start: 0.95,
                        delay: i * 80,
                        duration: prefersReducedMotion() ? 0 : 250,
                      }}>
                      <span
                        class="timecode block text-2xl font-bold {kind ===
                        'SEEN'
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
              {/if}
              <div class="v2:max-w-sm flex w-full flex-col gap-2.5">
                <button type="button" class="btn btn-primary" onclick={another}>
                  {m.starter_another()}
                </button>
                {#if following}
                  <button
                    type="button"
                    class="btn bg-surface v2:bg-surface-2 hover:bg-surface-2 transition-colors duration-150"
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
          {/if}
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
    {:else if v2}
      <dl
        class="text-soft flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 pt-4 text-[0.9375rem] {aside
          ? 'md:col-start-2 md:row-start-4 md:flex-col md:items-start md:justify-start md:pt-6'
          : ''}">
        {#each HINTS as hint (hint.what())}
          <div class="flex items-center gap-3">
            <dt class="flex gap-1 {aside ? 'md:w-28' : ''}">
              {#each hint.keys as key (key)}<KeyCap label={key} />{/each}
            </dt>
            <dd>{hint.what()}</dd>
          </div>
        {/each}
      </dl>
    {:else}
      <p
        class="text-dim flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 pt-3 text-xs [&>span]:whitespace-nowrap {aside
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

<style>
  /* The last frame: a slowly turning rainbow foil, livelier under the mouse. */
  @property --iris {
    syntax: "<angle>";
    inherits: false;
    initial-value: 0deg;
  }

  :global(.platinum),
  .sheen {
    background: conic-gradient(
      from var(--iris),
      #eef2f8,
      #ffb8e8,
      #b8eaff,
      #c9ffb8,
      #fff0b8,
      #eef2f8
    );
    animation: starter-iris 9s linear infinite;
  }

  .sheen {
    position: absolute;
    inset: 0.25rem;
    border-radius: 1.25rem;
    pointer-events: none;
    mix-blend-mode: overlay;
    opacity: 0.22;
    animation-direction: reverse;
    transition: opacity 300ms;
  }

  :global(.platinum:hover),
  :global(.platinum:hover) .sheen {
    animation-duration: 2.5s;
  }

  :global(.platinum:hover) .sheen {
    opacity: 0.5;
  }

  @keyframes -global-starter-iris {
    to {
      --iris: 360deg;
    }
  }

  .tab-count {
    display: inline-block;
    animation: count-pop 350ms cubic-bezier(0.2, 0.9, 0.3, 1.6);
  }

  @keyframes count-pop {
    40% {
      scale: 1.7;
    }
  }

  /* Sprocket holes along both edges, as on a strip of film. */
  .film {
    background: #07080a;
  }

  .film::before,
  .film::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    height: 6px;
    background: repeating-linear-gradient(
      90deg,
      transparent 0 5px,
      var(--color-border) 5px 11px,
      transparent 11px 16px
    );
  }

  .film::before {
    top: 4px;
  }

  .film::after {
    bottom: 4px;
  }

  .frame {
    animation: land 450ms cubic-bezier(0.2, 0.9, 0.3, 1.5) backwards;
  }

  .frame.skipped {
    filter: grayscale(1) brightness(0.5);
    scale: 0.86;
  }

  @keyframes land {
    from {
      translate: 60px 0;
      scale: 0.6;
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .tab-count,
    .frame,
    :global(.platinum),
    .sheen {
      animation: none;
    }
  }
</style>
