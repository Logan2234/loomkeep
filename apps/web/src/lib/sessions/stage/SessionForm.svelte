<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import AnimatedNumberInput from "#lib/ui/AnimatedNumberInput.svelte";
  import { formatRuntime } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import {
    MAX_SESSION_DURATION_MINUTES,
    SESSION_NOTES_MAX_LENGTH,
  } from "@loomkeep/shared/contracts";
  import type { SessionCycleAction } from "@loomkeep/shared/enums";
  import { untrack } from "svelte";
  import { slide } from "svelte/transition";
  import type { CycleChoice, SessionDraft } from "../session-form";
  import { localDateInput } from "../session-presentation";
  import BigStepper from "./BigStepper.svelte";
  import ChipRow from "./ChipRow.svelte";

  // A reading or play session, new or corrected. It asks one thing: the page
  // reached for a book, how long for a game. The rest is already answered.
  interface InitialDraft {
    durationMinutes: number;
    occurredOn: string;
    notes: string | null;
    startPage?: number | null;
    endPage?: number | null;
    pagesRead?: number;
  }

  let {
    title,
    book,
    quickDurations,
    initial,
    choices = [],
    timed = false,
    busy = false,
    onSubmit,
    onClose,
  }: {
    title: string;
    /** The edition's pages and the one reached; left out for a game. */
    book?: { pageCount: number; currentPage: number };
    quickDurations: readonly number[];
    initial: InitialDraft;
    choices?: CycleChoice[];
    /** The timer measured it: its length and its day aren't asked. */
    timed?: boolean;
    busy?: boolean;
    onSubmit: (draft: SessionDraft) => void;
    onClose: () => void;
  } = $props();

  const PAGES_AHEAD = 10;
  const NEAR_LIMIT = SESSION_NOTES_MAX_LENGTH - 200;
  const reduced = prefersReducedMotion();
  const now = new Date();
  const today = localDateInput(now);
  const yesterday = localDateInput(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  );

  const start = untrack(() => initial);
  // A session entered as a bare count of pages is corrected as one.
  const bareCount =
    start.pagesRead !== undefined && !Number.isFinite(start.startPage);

  let duration = $state(start.durationMinutes);
  let otherDuration = $state(
    start.durationMinutes > 0 &&
      !untrack(() => quickDurations).includes(start.durationMinutes),
  );
  let occurredOn = $state(start.occurredOn);
  let otherDay = $state(![today, yesterday].includes(start.occurredOn));
  let notes = $state(start.notes ?? "");
  let action = $state<SessionCycleAction | undefined>(
    untrack(() => choices[0]?.action),
  );

  let count = $state(start.pagesRead ?? 0);
  let fromPage = $state(start.startPage ?? untrack(() => firstPage()));
  let toPage = $state(start.endPage ?? untrack(() => ahead(fromPage)));
  let movingStart = $state(false);

  function firstPage(): number {
    return action === "RESTART" ? 0 : (book?.currentPage ?? 0);
  }

  function ahead(from: number): number {
    return Math.min(book?.pageCount ?? 0, from + PAGES_AHEAD);
  }

  function choose(next: SessionCycleAction) {
    action = next;
    fromPage = firstPage();
    toPage = ahead(fromPage);
  }

  const read = $derived(Math.max(0, toPage - fromPage));
  const help = $derived(choices.find((c) => c.action === action)?.help);
  const valid = $derived(
    !!occurredOn &&
      (book ? (bareCount ? count > 0 : toPage > fromPage) : duration > 0),
  );

  const setMinutes = (minutes: number) =>
    (duration = Math.min(MAX_SESSION_DURATION_MINUTES, Math.max(0, minutes)));

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!valid || busy) return;
    onSubmit({
      durationMinutes: duration,
      occurredOn,
      notes: notes || null,
      cycleAction: action,
      pages: !book
        ? undefined
        : bareCount
          ? { pagesRead: count }
          : { startPage: fromPage, endPage: toPage },
    });
  }
</script>

{#snippet durationField()}
  <div class="bg-bg flex items-center justify-center gap-1.5 rounded-[10px]">
    <AnimatedNumberInput
      bind:value={duration}
      label={m.session_duration_minutes()}
      min={0}
      max={MAX_SESSION_DURATION_MINUTES}
      optional
      disabled={busy}
      class="h-12 w-24"
      numberClass="text-xl" />
    <span class="text-dim text-sm">{m.common_minutes_short()}</span>
  </div>
{/snippet}

{#snippet dayField()}
  <input
    class="input w-full"
    type="date"
    max={today}
    aria-label={m.session_date()}
    bind:value={occurredOn}
    disabled={busy} />
{/snippet}

{#snippet pagesBar(pageCount: number)}
  <div class="relative h-2.5 rounded-full bg-(--rail)">
    <span
      class="bar rounded-l-full bg-[color-mix(in_oklab,var(--btn)_60%,#2b1400)]"
      style:width="{(fromPage / pageCount) * 100}%"></span>
    <span
      class="bar bg-btn {fromPage === 0
        ? 'rounded-full'
        : 'rounded-r-full'} shadow-[0_0_12px_var(--btn)]"
      style:left="{(fromPage / pageCount) * 100}%"
      style:width="{(read / pageCount) * 100}%"></span>
  </div>
  <div class="mt-2 flex items-baseline justify-between gap-3 text-sm">
    <span class="text-accent font-semibold tabular-nums" role="status">
      {read === 1
        ? m.session_pages_gained_one()
        : m.session_pages_gained_many({ count: read })}
    </span>
    <button
      type="button"
      class="text-dim hover:text-fg decoration-border hover:decoration-fg tabular-nums underline underline-offset-4 transition-colors"
      aria-expanded={movingStart}
      onclick={() => (movingStart = !movingStart)}>
      {m.session_pages_out_of({ total: pageCount, start: fromPage })}
    </button>
  </div>
  {#if movingStart}
    <label
      class="bg-bg mt-2 flex items-center justify-between gap-3 rounded-[10px] py-0.5 pr-1 pl-3.5 text-sm"
      transition:slide={{ duration: reduced ? 0 : 180 }}>
      {m.book_session_start_page()}
      <AnimatedNumberInput
        bind:value={fromPage}
        label={m.book_session_start_page()}
        min={0}
        max={pageCount}
        disabled={busy}
        class="h-11 w-24"
        numberClass="text-xl" />
    </label>
  {/if}
{/snippet}

<Modal {title} onclose={onClose}>
  <form class="flex flex-col gap-5" onsubmit={submit}>
    {#if choices.length > 0}
      <div>
        <ChipRow
          label={m.session_what_for()}
          options={choices.map((c) => ({ value: c.action, label: c.label }))}
          value={action ?? null}
          disabled={busy}
          onPick={choose} />
        {#if help}<p class="text-dim mt-2 text-sm">{help}</p>{/if}
      </div>
    {/if}

    <div>
      {#if book && bareCount}
        <p class="text-soft mb-1 text-center">{m.book_session_pages()}</p>
        <BigStepper
          bind:value={count}
          min={1}
          max={book.pageCount}
          decreaseLabel={m.session_value_decrease({
            label: m.book_session_pages(),
          })}
          increaseLabel={m.session_value_increase({
            label: m.book_session_pages(),
          })}
          disabled={busy}>
          <AnimatedNumberInput
            bind:value={count}
            label={m.book_session_pages()}
            min={1}
            max={book.pageCount}
            disabled={busy}
            class="h-18 w-36"
            numberClass="text-6xl" />
        </BigStepper>
      {:else if book}
        <p class="text-soft mb-1 text-center">{m.session_at_page()}</p>
        <BigStepper
          bind:value={toPage}
          min={0}
          max={book.pageCount}
          decreaseLabel={m.session_value_decrease({
            label: m.book_session_end_page(),
          })}
          increaseLabel={m.session_value_increase({
            label: m.book_session_end_page(),
          })}
          disabled={busy}>
          <AnimatedNumberInput
            bind:value={toPage}
            label={m.book_session_end_page()}
            min={0}
            max={book.pageCount}
            disabled={busy}
            class="h-18 w-36"
            numberClass="text-6xl" />
        </BigStepper>
        <div class="mt-3">{@render pagesBar(book.pageCount)}</div>
      {:else}
        <p class="text-soft mb-1 text-center">{m.session_played_for()}</p>
        {#if timed}
          <p
            class="font-display text-center text-6xl leading-tight font-extrabold tracking-tight">
            {formatRuntime(duration)}
          </p>
        {:else}
          <BigStepper
            bind:value={duration}
            min={0}
            max={MAX_SESSION_DURATION_MINUTES}
            step={15}
            decreaseLabel={m.session_duration_decrease()}
            increaseLabel={m.session_duration_increase()}
            disabled={busy}>
            <span class="flex items-baseline gap-0.5">
              <AnimatedNumberInput
                bind:value={
                  () => Math.floor(duration / 60),
                  (hours) => setMinutes(hours * 60 + (duration % 60))
                }
                label={m.session_duration_hours()}
                min={0}
                max={Math.floor(MAX_SESSION_DURATION_MINUTES / 60)}
                disabled={busy}
                class="h-18 {duration >= 600 ? 'w-24' : 'w-14'}"
                numberClass="text-6xl" />
              <span class="text-soft text-2xl font-bold">
                {m.common_hours_short()}
              </span>
              <AnimatedNumberInput
                bind:value={
                  () => duration % 60,
                  (minutes) =>
                    setMinutes(Math.floor(duration / 60) * 60 + minutes)
                }
                label={m.session_duration_minutes()}
                min={0}
                max={59}
                disabled={busy}
                digits={2}
                class="h-18 w-24"
                numberClass="text-6xl" />
            </span>
          </BigStepper>
        {/if}
      {/if}
    </div>

    {#if timed && book}
      <p class="text-soft flex items-center gap-2">
        <Icon name="timer" class="h-4.5 w-4.5" />
        {m.session_timed({ time: formatRuntime(duration) })}
      </p>
    {:else if !timed && book}
      <ChipRow
        label={m.session_duration_optional()}
        options={[
          ...quickDurations.map((minutes) => ({
            value: minutes,
            label: formatRuntime(minutes),
          })),
          { value: -1, label: m.common_other() },
        ]}
        value={otherDuration ? -1 : duration || null}
        disabled={busy}
        onPick={(minutes) => {
          if (minutes === -1) {
            otherDuration = !otherDuration;
            if (!otherDuration) duration = 0;
            return;
          }
          otherDuration = false;
          duration = duration === minutes ? 0 : minutes;
        }}
        field={otherDuration ? durationField : null} />
    {:else if !timed}
      <ChipRow
        label={m.session_duration()}
        options={quickDurations.map((minutes) => ({
          value: minutes,
          label: formatRuntime(minutes),
        }))}
        value={duration}
        disabled={busy}
        onPick={(minutes) => (duration = minutes)} />
    {/if}

    {#if !timed}
      <ChipRow
        label={m.session_when()}
        options={[
          { value: today, label: m.common_today() },
          { value: yesterday, label: m.common_yesterday() },
          { value: "other", label: m.session_other_day() },
        ]}
        value={otherDay ? "other" : occurredOn}
        disabled={busy}
        onPick={(day) => {
          otherDay = day === "other";
          if (!otherDay) occurredOn = day;
        }}
        field={otherDay ? dayField : null} />
    {/if}

    <label class="block">
      <span class="sr-only">{m.session_notes()}</span>
      <textarea
        class="input min-h-20 w-full resize-y leading-relaxed"
        rows="2"
        maxlength={SESSION_NOTES_MAX_LENGTH}
        placeholder={m.session_memory()}
        bind:value={notes}
        disabled={busy}></textarea>
      {#if notes.length > NEAR_LIMIT}
        <span class="text-dim mt-1 block text-right text-xs tabular-nums">
          {notes.length} / {SESSION_NOTES_MAX_LENGTH}
        </span>
      {/if}
    </label>

    <button
      type="submit"
      class="btn btn-primary h-12 w-full"
      disabled={busy || !valid}>
      {m.session_save()}
    </button>
  </form>
</Modal>

<style>
  .bar {
    position: absolute;
    inset-block: 0;
    transition:
      left 250ms cubic-bezier(0.2, 0.8, 0.2, 1),
      width 250ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  @media (prefers-reduced-motion: reduce) {
    .bar {
      transition: none;
    }
  }
</style>
