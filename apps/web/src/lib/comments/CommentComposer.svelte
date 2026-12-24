<script lang="ts" module>
  import type {
    CommentMentionBody,
    CommentMentionDto,
    MessageWorkDto,
    UserSummaryDto,
  } from "#lib/api/generated/contracts.js";

  export interface CommentDraft {
    text: string;
    spoilerTag: boolean;
    mentions: CommentMentionBody[];
  }
</script>

<script lang="ts">
  // A work's comment being written, replied or edited — the way Messages'
  // composer writes: Enter sends, Shift+Enter breaks the line, markdown and
  // its shortcuts, `#` works, `/spoiler`. Plus `@` for the people of the
  // discussion, as comments always had.
  import { getCommentParticipants } from "#lib/api/client.js";
  import {
    formatShortcut,
    placeUserMentions,
    readSlashCommand,
    toggleFormat,
    type ChatFormat,
  } from "#lib/chat/chat-markdown.js";
  import {
    deserializeMentions,
    mentionAtCaret,
    serializeMentions,
    type Mention,
  } from "#lib/chat/composer-mentions.js";
  import {
    completeShortcode,
    emojiAtCaret,
    findEmoji,
    type Emoji,
  } from "#lib/chat/emoji.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { type WorkTargetType } from "@loomkeep/shared/enums";
  import { COMMENT_TEXT_MAX_LENGTH } from "@loomkeep/shared/contracts";
  import { tick } from "svelte";
  import { scale } from "svelte/transition";
  import Avatar from "../ui/Avatar.svelte";
  import ChatEmojiPicker from "../chat/ChatEmojiPicker.svelte";
  import ChatWorkPicker from "../chat/ChatWorkPicker.svelte";
  import MarkdownField from "../chat/MarkdownField.svelte";
  import FormatSelectionBar, {
    selectionBarAt,
    type SelectionBar,
  } from "../chat/FormatSelectionBar.svelte";
  import Icon from "../ui/Icon.svelte";

  let {
    id,
    targetType,
    targetId,
    label,
    placeholder = "",
    submitLabel,
    initial = null,
    allowSpoilerTag = true,
    waitSeconds = 0,
    busy = false,
    framed = false,
    autofocus = false,
    onsubmit,
    oncancel,
    oneditlast,
  }: {
    id: string;
    targetType: WorkTargetType;
    targetId: string;
    label: string;
    placeholder?: string;
    submitLabel: string;
    /** An edited comment, as stored. */
    initial?: {
      text: string;
      spoilerTag: boolean;
      mentions: CommentMentionDto[];
    } | null;
    allowSpoilerTag?: boolean;
    /** The posting cooldown still running, in seconds. */
    waitSeconds?: number;
    busy?: boolean;
    /** The discussion's own composer, at its foot. */
    framed?: boolean;
    autofocus?: boolean;
    /** Resolves true once posted: the field then empties. */
    onsubmit: (draft: CommentDraft) => Promise<boolean>;
    oncancel?: () => void;
    /** ↑ in an empty field: edit the viewer's last comment. */
    oneditlast?: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  // A command's name, the same in every language.
  const SPOILER_COMMAND = "/spoiler";
  const v2 = isUiV2();
  /** The V2 only counts once the limit is in sight. */
  const COUNTER_FROM = COMMENT_TEXT_MAX_LENGTH * 0.8;

  let field = $state<MarkdownField | null>(null);
  let workPicker = $state<ChatWorkPicker | null>(null);
  let emojiPicker = $state<ChatEmojiPicker | null>(null);
  let value = $state("");
  let spoilerTag = $state(false);
  // Works mentioned with `#` show as `#Title` and go as tokens; people
  // picked with `@` go with where their `@username` ends up.
  let works = $state<Mention[]>([]);
  let people = $state<{ id: string; username: string }[]>([]);
  let workAt = $state<{ start: number; query: string } | null>(null);
  let dismissedWorkAt = $state<number | null>(null);
  let emojiAt = $state<{ start: number; query: string } | null>(null);
  let dismissedEmojiAt = $state<number | null>(null);
  let personAt = $state<{ start: number; query: string } | null>(null);
  let candidates = $state<UserSummaryDto[]>([]);
  let activeCandidate = $state(0);
  let selectionBar = $state<SelectionBar | null>(null);
  let participantsRequest = 0;

  $effect(() => {
    if (!initial) return;
    const stored = deserializeMentions(initial.text);
    value = stored.text;
    works = stored.mentions;
    people = initial.mentions.map(({ id, username }) => ({ id, username }));
    spoilerTag = initial.spoilerTag;
  });

  $effect(() => {
    if (!autofocus || !field) return;
    void tick().then(() => {
      field?.focus();
      field?.select(value.length);
    });
  });

  // `/spoiler` is the one command a comment knows.
  const offersCommand = $derived(/^\/s?p?o?i?l?e?r?$/i.test(value));
  const serialized = $derived(serializeMentions(value, works));
  const sendable = $derived(
    readSlashCommand(serialized).text.length > 0 &&
      serialized.length <= COMMENT_TEXT_MAX_LENGTH,
  );
  const emojis = $derived(emojiAt ? findEmoji(emojiAt.query) : []);

  function setValue(next: string) {
    value = next;
  }

  function readMentions() {
    if (!field?.hasFocus()) {
      workAt = null;
      emojiAt = null;
      personAt = null;
      return;
    }
    const caret = field.selection().start;

    const emoji = emojiAtCaret(value, caret);
    emojiAt = emoji && emoji.start !== dismissedEmojiAt ? emoji : null;
    if (!emoji) dismissedEmojiAt = null;

    const work = appConfig.chatEnabled ? mentionAtCaret(value, caret) : null;
    workAt = work && work.start !== dismissedWorkAt ? work : null;
    if (!work) dismissedWorkAt = null;

    const typed = /(^|[^\w.@])@([a-zA-Z0-9_]*)$/.exec(value.slice(0, caret));
    const person = typed
      ? { start: caret - typed[2].length - 1, query: typed[2] }
      : null;
    if (
      person?.query !== personAt?.query ||
      person?.start !== personAt?.start
    ) {
      personAt = person;
      activeCandidate = 0;
      void loadCandidates(person?.query ?? null);
    }
  }

  async function loadCandidates(query: string | null) {
    const request = ++participantsRequest;
    if (query === null) {
      candidates = [];
      return;
    }
    try {
      const found = await getCommentParticipants(targetType, targetId, query);
      if (request === participantsRequest) candidates = found;
    } catch {
      if (request === participantsRequest) candidates = [];
    }
  }

  function insert(at: number, inserted: string) {
    if (!field) return;
    const caret = field.selection().start;
    setValue(value.slice(0, at) + inserted + value.slice(caret));
    void tick().then(() => {
      field?.focus();
      field?.select(at + inserted.length);
    });
  }

  function pickWork(work: MessageWorkDto) {
    if (!workAt) return;
    if (!works.some((mention) => mention.title === work.title)) {
      works = [...works, { title: work.title, href: work.href }];
    }
    const at = workAt.start;
    insert(at, `#${work.title} `);
    workAt = null;
    dismissedWorkAt = at;
  }

  function pickEmoji(emoji: Emoji) {
    if (!emojiAt) return;
    insert(emojiAt.start, `${emoji.emoji} `);
    emojiAt = null;
  }

  function pickPerson(person: UserSummaryDto) {
    if (!personAt) return;
    people = [...people, { id: person.id, username: person.username }];
    insert(personAt.start, `@${person.username} `);
    personAt = null;
    candidates = [];
  }

  function format(kind: ChatFormat) {
    if (!field) return;
    const { start: selectionStart, end: selectionEnd } = field.selection();
    if (selectionStart === selectionEnd) return;
    const next = toggleFormat(value, selectionStart, selectionEnd, kind);
    setValue(next.value);
    void tick().then(() => {
      field?.focus();
      field?.select(next.start, next.end);
      selectionBar = selectionBarAt(field, value);
    });
  }

  function onselectionchange() {
    readMentions();
    selectionBar = selectionBarAt(field, value);
  }

  async function submit() {
    if (!sendable || busy || waitSeconds > 0) return;
    const { text, spoiler } = readSlashCommand(serialized);
    const posted = await onsubmit({
      text,
      spoilerTag: allowSpoilerTag && (spoiler || spoilerTag),
      mentions: placeUserMentions(text, people),
    });
    if (!posted) return;
    setValue("");
    works = [];
    people = [];
    spoilerTag = false;
  }

  function onkeydown(event: KeyboardEvent) {
    if (workAt && workPicker?.handleKey(event)) return;
    if (emojiAt && emojis.length > 0 && emojiPicker?.handleKey(event)) {
      return;
    }

    if (personAt && candidates.length > 0) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : candidates.length - 1;
        activeCandidate = (activeCandidate + step) % candidates.length;
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        pickPerson(candidates[activeCandidate]);
        return;
      }
    }
    if (personAt && event.key === "Escape") {
      event.preventDefault();
      personAt = null;
      candidates = [];
      return;
    }

    if (offersCommand && value !== "") {
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        setValue(`${SPOILER_COMMAND} `);
        return;
      }
    }

    const shortcut = formatShortcut(event);
    if (shortcut) {
      event.preventDefault();
      format(shortcut);
    } else if (
      event.key === "ArrowUp" &&
      value === "" &&
      !initial &&
      !event.altKey &&
      !(event.ctrlKey || event.metaKey)
    ) {
      if (oneditlast) {
        event.preventDefault();
        oneditlast();
      }
    } else if (event.key === "Escape" && oncancel) {
      event.preventDefault();
      oncancel();
    } else if (event.key === "Enter" && !event.shiftKey && !layout.compact) {
      // On a phone, Enter is a new line: the send button is right there.
      event.preventDefault();
      void submit();
    }
  }
</script>

<div
  class="flex rounded-xl border transition-[border-color] duration-150
    {v2
    ? 'bg-surface-2 focus-within:border-fg/25 items-end gap-1 border-transparent py-1.5 pr-1.5 pl-4'
    : 'flex-col gap-2'}
    {v2
    ? ''
    : framed
      ? 'border-border bg-surface hover:border-fg/25 focus-within:border-fg/25 px-3 py-2.5'
      : 'border-border bg-surface-2 p-2.5'}">
  <div class="v2:min-w-0 v2:flex-1 v2:py-1.75 relative">
    {#if workAt}
      <ChatWorkPicker
        bind:this={workPicker}
        query={workAt.query}
        holdsEnter={false}
        onpick={pickWork}
        oncancel={() => {
          dismissedWorkAt = workAt?.start ?? null;
          workAt = null;
        }} />
    {:else if emojiAt && emojis.length > 0}
      <ChatEmojiPicker
        bind:this={emojiPicker}
        {emojis}
        query={emojiAt.query}
        onpick={pickEmoji}
        oncancel={() => {
          dismissedEmojiAt = emojiAt?.start ?? null;
          emojiAt = null;
        }} />
    {:else if personAt && candidates.length > 0}
      <div
        transition:scale={{ duration: reduced ? 0 : 150, start: 0.97 }}
        role="listbox"
        id="{id}-people"
        aria-label={m.comments_mention_suggestions()}
        class="border-border bg-surface absolute inset-x-0 bottom-full z-30 mb-2 rounded-xl border p-1 shadow-xl"
        style="transform-origin: bottom left;">
        {#each candidates as candidate, index (candidate.id)}
          <button
            type="button"
            role="option"
            aria-selected={index === activeCandidate}
            class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors duration-150
              {index === activeCandidate
              ? 'bg-surface-2'
              : 'hover:bg-surface-2'}"
            onmousedown={(event) => event.preventDefault()}
            onclick={() => pickPerson(candidate)}>
            <Avatar
              seed={candidate.username}
              url={candidate.avatarUrl}
              size={24} />
            <span class="min-w-0">
              <span class="block truncate text-xs font-semibold">
                {candidate.displayName}
              </span>
              <span class="text-dim text-micro block truncate">
                @{candidate.username}
              </span>
            </span>
          </button>
        {/each}
      </div>
    {:else if offersCommand && value !== ""}
      <div
        transition:scale={{ duration: reduced ? 0 : 150, start: 0.97 }}
        role="listbox"
        aria-label={m.chat_commands()}
        class="border-border bg-surface absolute inset-x-0 bottom-full z-30 mb-2 rounded-xl border p-1.5 shadow-xl"
        style="transform-origin: bottom left;">
        <button
          type="button"
          role="option"
          aria-selected="true"
          class="bg-surface-2 flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left"
          onmousedown={(e) => e.preventDefault()}
          onclick={() => {
            setValue(`${SPOILER_COMMAND} `);
            void tick().then(() => {
              field?.focus();
              field?.select(value.length);
            });
          }}>
          <span
            class="bg-surface grid h-8 w-8 shrink-0 place-items-center rounded-lg">
            <Icon name="eye-off" class="h-4 w-4" />
          </span>
          <span class="min-w-0">
            <span class="block text-sm font-semibold">{SPOILER_COMMAND}</span>
            <span class="text-dim block text-xs">
              {m.chat_command_spoiler()}
            </span>
          </span>
        </button>
      </div>
    {/if}

    <MarkdownField
      bind:this={field}
      bind:value
      {label}
      {placeholder}
      mentions={works}
      class="selection:bg-accent/30 block w-full text-sm leading-relaxed
        {framed && !v2 ? '[&_.cm-content]:min-h-[3.25em]' : ''}
        {v2 ? 'text-base leading-snug' : ''}
        {layout.compact ? 'text-base' : ''}"
      oninput={() => {
        const completed =
          field && completeShortcode(value, field.selection().start);
        if (completed) {
          value = completed.value;
          void tick().then(() => field?.select(completed.caret));
        }
      }}
      onselect={onselectionchange}
      {onkeydown}
      onblur={() => {
        selectionBar = null;
        workAt = null;
        emojiAt = null;
        setTimeout(() => {
          personAt = null;
          candidates = [];
        }, 120);
      }} />
  </div>

  {#if v2}
    <div class="flex items-center gap-0.5">
      {#if serialized.length > COUNTER_FROM}
        <span
          class="mr-1 text-xs tabular-nums {serialized.length >
          COMMENT_TEXT_MAX_LENGTH
            ? 'text-danger'
            : 'text-dim'}">
          {serialized.length}/{COMMENT_TEXT_MAX_LENGTH}
        </span>
      {/if}
      {#if allowSpoilerTag}
        {@const label = spoilerTag
          ? m.comment_unmark_spoiler()
          : m.comment_mark_spoiler()}
        <button
          type="button"
          aria-pressed={spoilerTag}
          aria-label={label}
          title={label}
          class="btn-icon h-9 w-9 {spoilerTag
            ? 'text-accent bg-accent/15'
            : ''}"
          onclick={() => (spoilerTag = !spoilerTag)}>
          <Icon name="eye-off" class="h-4.5 w-4.5" />
        </button>
      {/if}
      {#if oncancel}
        <button
          type="button"
          class="btn-icon h-9 w-9"
          aria-label={m.common_cancel()}
          title={m.common_cancel()}
          onclick={oncancel}>
          <Icon name="x" class="h-4.5 w-4.5" />
        </button>
      {/if}
      <button
        type="button"
        class="bg-btn text-btn-fg ml-1 grid h-9 min-w-9 shrink-0 place-items-center rounded-[10px] px-2 text-sm font-semibold tabular-nums transition-[opacity,scale] duration-150 enabled:hover:brightness-105 enabled:active:scale-95 disabled:opacity-35 motion-reduce:transition-none"
        aria-label={submitLabel}
        title={submitLabel}
        disabled={!sendable || busy || waitSeconds > 0}
        onclick={() => void submit()}>
        {#if waitSeconds > 0}
          {m.common_wait_seconds({ seconds: waitSeconds })}
        {:else}
          <Icon name={initial ? "check" : "send"} class="h-4.5 w-4.5" />
        {/if}
      </button>
    </div>
  {:else}
    <div
      class="flex items-center gap-2 {framed
        ? 'border-border border-t pt-2'
        : ''}">
      {#if allowSpoilerTag}
        <button
          type="button"
          aria-pressed={spoilerTag}
          onclick={() => (spoilerTag = !spoilerTag)}
          class="inline-flex h-7 items-center gap-1.5 rounded-md px-1.5 text-xs font-semibold transition-colors duration-150
          {spoilerTag
            ? 'text-accent bg-accent/10'
            : 'text-dim hover:text-fg hover:bg-surface-2'}">
          <Icon name="eye-off" class="h-3.5 w-3.5" />
          {spoilerTag ? m.comment_unmark_spoiler() : m.comment_mark_spoiler()}
        </button>
      {/if}
      <span
        class="timecode text-micro ml-auto tabular-nums {serialized.length >
        COMMENT_TEXT_MAX_LENGTH
          ? 'text-danger'
          : 'text-dim'}">
        {serialized.length}/{COMMENT_TEXT_MAX_LENGTH}
      </span>
      {#if oncancel}
        <button type="button" class="btn btn-ghost btn-sm" onclick={oncancel}>
          {m.common_cancel()}
        </button>
      {/if}
      <button
        type="button"
        class="btn btn-primary btn-sm h-8 px-3"
        disabled={!sendable || busy || waitSeconds > 0}
        onclick={() => void submit()}>
        {waitSeconds > 0
          ? m.common_wait_seconds({ seconds: waitSeconds })
          : submitLabel}
      </button>
    </div>
  {/if}
</div>

{#if selectionBar}
  <FormatSelectionBar bar={selectionBar} onformat={format} />
{/if}
