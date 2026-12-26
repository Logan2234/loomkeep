<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import AlertBell from "#lib/ui/AlertBell.svelte";
  import AnimatedHeight from "#lib/ui/AnimatedHeight.svelte";
  import BrandMark from "#lib/ui/BrandMark.svelte";
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import CopyLabel from "#lib/ui/CopyLabel.svelte";
  import CountUp from "#lib/ui/CountUp.svelte";
  import EmoteCount from "#lib/ui/EmoteCount.svelte";
  import FavoriteStar from "#lib/ui/FavoriteStar.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import PickedTick from "#lib/ui/PickedTick.svelte";
  import SealedEnvelope from "#lib/ui/SealedEnvelope.svelte";
  import SwapText from "#lib/ui/SwapText.svelte";
  import SwipeDeck, { type SwipeAction } from "#lib/ui/SwipeDeck.svelte";
  import Wordmark from "#lib/ui/Wordmark.svelte";

  let { part }: { part: "buttons" | "values" | "brand" | "deck" } = $props();

  const WORK_MS = 1200;
  let busy = $state(false);
  let done = $state(false);
  let copied = $state(false);
  let favorite = $state(false);
  let alerts = $state(false);
  let mine = $state(false);

  function work() {
    busy = true;
    done = false;
    setTimeout(() => {
      busy = false;
      done = true;
    }, WORK_MS);
  }

  function copy() {
    copied = true;
    setTimeout(() => (copied = false), WORK_MS);
  }

  const TITLES = [
    m.admin_components_sample_title_one(),
    m.admin_components_sample_title_two(),
    m.admin_components_sample_title_three(),
  ];
  let shown = $state(0);
  let tall = $state(false);

  const ACTIONS: SwipeAction[] = [
    {
      id: "skip",
      direction: "left",
      label: m.common_skip(),
      stamp: m.common_skip(),
      icon: "x",
      tone: "dim",
    },
    {
      id: "add",
      direction: "right",
      label: m.common_add(),
      stamp: m.common_add(),
      icon: "check",
      tone: "success",
    },
  ];
  let left = $state(TITLES);
</script>

{#if part === "buttons"}
  <div class="flex flex-wrap items-center gap-3">
    <button
      type="button"
      class="btn btn-primary"
      disabled={busy}
      onclick={work}>
      <BusyLabel {busy} {done} busyLabel={m.common_loading()}>
        {m.common_save()}
      </BusyLabel>
    </button>
    <button type="button" class="btn btn-ghost" onclick={copy}>
      <CopyLabel
        {copied}
        icon="link"
        label={m.common_copy_link()}
        copiedLabel={m.common_copied()} />
    </button>
    <button
      type="button"
      class="btn-icon-bordered"
      aria-label={m.common_favorite()}
      aria-pressed={favorite}
      onclick={() => (favorite = !favorite)}>
      <FavoriteStar on={favorite} />
    </button>
    <button
      type="button"
      class="btn-icon-bordered"
      aria-label={m.common_notifications()}
      aria-pressed={alerts}
      onclick={() => (alerts = !alerts)}>
      <AlertBell on={alerts} />
    </button>
    <button
      type="button"
      class="btn btn-ghost gap-1.5"
      aria-pressed={mine}
      onclick={() => (mine = !mine)}>
      <EmoteCount glyph="🍿" count={mine ? 10 : 9} {mine} />
    </button>
  </div>
{:else if part === "values"}
  <div class="flex flex-wrap items-center gap-6">
    <button
      type="button"
      class="btn btn-ghost"
      onclick={() => (shown = (shown + 1) % TITLES.length)}>
      <SwapText text={TITLES[shown]} />
    </button>
    {#key shown}
      <PickedTick />
      <span class="font-display text-3xl font-extrabold tabular-nums">
        <CountUp text={formatNumber(1248 * (shown + 1))} />
      </span>
    {/key}
  </div>
  <div class="mt-5 max-w-md">
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      aria-expanded={tall}
      onclick={() => (tall = !tall)}>
      {m.common_more()}
    </button>
    <AnimatedHeight class="card mt-3">
      <p class="p-4">
        {m.admin_components_tooltip_long_text().repeat(tall ? 4 : 1)}
      </p>
    </AnimatedHeight>
  </div>
{:else if part === "brand"}
  <div class="flex flex-wrap items-center gap-8">
    <BrandMark class="h-12 w-12" />
    <span class="font-display text-2xl font-extrabold"><Wordmark /></span>
    <SealedEnvelope />
    <SealedEnvelope confirmed tone="good" />
    <SealedEnvelope seal="x" tone="bad" />
  </div>
{:else}
  <div class="mx-auto max-w-64">
    <SwipeDeck
      items={left}
      key={(title) => title}
      actions={ACTIONS}
      label={m.admin_components_carousel_label()}
      undoLabel={m.common_undo()}
      ondecide={(title) => (left = left.filter((item) => item !== title))}
      onundo={(title) => (left = [title, ...left])}>
      {#snippet card(title)}
        <div
          class="bg-surface-2 font-display grid h-full w-full place-items-center p-4 text-center text-xl font-bold">
          {title}
        </div>
      {/snippet}
      {#snippet done()}
        <button
          type="button"
          class="btn btn-ghost"
          onclick={() => (left = TITLES)}>
          {m.common_reset()}
        </button>
      {/snippet}
    </SwipeDeck>
  </div>
{/if}
