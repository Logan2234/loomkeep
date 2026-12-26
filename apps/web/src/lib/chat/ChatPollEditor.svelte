<script lang="ts">
  import type { MessageWorkDto } from "#lib/api/generated/contracts.js";
  import { pollReady, type PollOptionDraft } from "#lib/chat/commands.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Poster from "#lib/work/Poster.svelte";
  import {
    MESSAGE_TEXT_MAX_LENGTH,
    POLL_OPTION_MAX_LENGTH,
    POLL_OPTIONS_MAX,
  } from "@loomkeep/shared/contracts";
  import { onMount, tick } from "svelte";
  import { scale } from "svelte/transition";
  import ChatWorkPicker from "./ChatWorkPicker.svelte";

  // The V2's poll being written: its question, its choices and its button in
  // one place. It takes the composer's room until it is sent or dropped.
  let {
    question = $bindable(),
    options = $bindable(),
    busy,
    onsend,
    oncancel,
  }: {
    question: string;
    options: PollOptionDraft[];
    busy: boolean;
    onsend: () => void;
    oncancel: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  let root = $state<HTMLDivElement | null>(null);
  let title = $state<HTMLInputElement | null>(null);
  let picker = $state<ChatWorkPicker | null>(null);
  // The choice whose `#` search is open.
  let searching = $state<number | null>(null);
  const query = $derived(
    searching === null
      ? null
      : (/^#(.+)$/.exec(options[searching]?.text.trim() ?? "")?.[1] ?? null),
  );
  const ready = $derived(pollReady(question, options));

  onMount(() => title?.focus());

  const inputAt = (index: number) =>
    root?.querySelector<HTMLInputElement>(`[data-option="${index}"]`);

  // Writing in the last line opens the next one: there is always a choice to
  // add, without a button for it.
  function write(index: number, text: string) {
    options[index] = { text, work: null };
    searching = text.trim().startsWith("#") ? index : null;
    grow();
  }

  function grow() {
    const last = options.at(-1);
    if ((last?.text.trim() || last?.work) && options.length < POLL_OPTIONS_MAX)
      options.push({ text: "", work: null });
  }

  async function choose(index: number, work: MessageWorkDto) {
    options[index] = { text: work.title, work };
    searching = null;
    grow();
    await tick();
    root?.querySelector<HTMLInputElement>("input[data-empty]")?.focus();
  }

  async function remove(index: number) {
    if (options.length > 2) options.splice(index, 1);
    else options[index] = { text: "", work: null };
    grow();
    await tick();
    inputAt(Math.min(index, options.length - 1))?.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (searching === null) oncancel();
      else searching = null;
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={root}
  {onkeydown}
  transition:scale={{ duration: reduced ? 0 : 150, start: 0.97 }}
  class="bg-surface-2 mb-1 rounded-[18px] p-3"
  style="transform-origin: bottom left;">
  <div class="flex items-center gap-2 pl-2">
    <input
      bind:this={title}
      bind:value={question}
      maxlength={MESSAGE_TEXT_MAX_LENGTH}
      placeholder={m.chat_poll_write()}
      aria-label={m.chat_poll_question()}
      class="font-display placeholder:text-dim min-w-0 flex-1 bg-transparent text-xl font-bold outline-none!"
      onkeydown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        inputAt(0)?.focus();
      }} />
    <button
      type="button"
      class="btn-icon h-10 w-10"
      aria-label={m.chat_poll_cancel()}
      onclick={oncancel}>
      <Icon name="x" class="h-4.5 w-4.5" />
    </button>
  </div>

  {#each options as option, i (i)}
    <div
      class="bg-surface focus-within:ring-accent relative mt-1.75 flex h-13 items-center gap-3 rounded-xl pr-1 ring-inset focus-within:ring-2 {option.work
        ? 'pl-1.5'
        : 'pl-3.5'}">
      {#if searching === i && query}
        <ChatWorkPicker
          bind:this={picker}
          {query}
          holdsEnter={false}
          onpick={(work) => choose(i, work)}
          oncancel={() => (searching = null)} />
      {/if}
      {#if option.work}
        <span class="h-10.5 w-7 shrink-0 overflow-hidden rounded-[5px]">
          <Poster
            src={option.work.imageUrl}
            title={option.work.title}
            alt=""
            caption={false} />
        </span>
        <b class="min-w-0 flex-1 truncate font-semibold">{option.work.title}</b>
      {:else}
        <input
          data-option={i}
          data-empty={option.text.trim() ? undefined : ""}
          class="placeholder:text-dim h-full min-w-0 flex-1 bg-transparent font-semibold outline-none! placeholder:font-normal"
          value={option.text}
          maxlength={POLL_OPTION_MAX_LENGTH}
          placeholder={i < 2
            ? m.chat_poll_choice({ number: i + 1 })
            : m.chat_poll_add_choice()}
          aria-label={m.chat_poll_option_label({ number: i + 1 })}
          oninput={(event) => write(i, event.currentTarget.value)}
          onkeydown={(event) => {
            if (searching === i && query && picker?.handleKey(event)) return;
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (inputAt(i + 1)) inputAt(i + 1)?.focus();
            else if (ready) onsend();
          }}
          onblur={() => {
            if (searching === i) setTimeout(() => (searching = null), 150);
          }} />
      {/if}
      {#if option.work || option.text.trim()}
        <button
          type="button"
          class="btn-icon h-10 w-10"
          aria-label={m.chat_poll_remove_choice({ number: i + 1 })}
          onclick={() => remove(i)}>
          <Icon name="x" class="h-4 w-4" />
        </button>
      {/if}
    </div>
  {/each}

  <div class="flex flex-wrap items-center justify-between gap-3 pt-3 pl-2">
    <span class="text-soft text-sm">{m.chat_poll_rule()}</span>
    <button
      type="button"
      class="btn btn-primary ml-auto"
      disabled={!ready || busy}
      onclick={onsend}>
      {m.common_send()}
    </button>
  </div>
</div>
