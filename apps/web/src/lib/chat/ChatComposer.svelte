<script lang="ts">
  import { debouncedValue } from "#lib/ui/debounced-value.svelte.js";
  import type {
    MessageDto,
    MessageWorkDto,
    MyListDto,
    MyReviewDto,
    PickReelWorkDto,
    ReviewTargetSummaryDto,
    SendMessageBody,
  } from "#lib/api/generated/contracts.js";
  import { drawPick, editMessage, sendMessage } from "#lib/api/chat.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { upsertMessage, type MessagePages } from "#lib/chat/chat-cache.js";
  import {
    listShareable,
    ratingLabel,
    reviewedTitle,
  } from "#lib/chat/attachments.js";
  import { chatDrafts as drafts } from "#lib/chat/chat.svelte.js";
  import {
    pickChoices,
    pollReady,
    WHERE_KINDS,
    type PickChoice,
    type PollOptionDraft,
    type SagaChoice,
  } from "#lib/chat/commands.js";
  import {
    completeShortcode,
    emojiAtCaret,
    findEmoji,
    type Emoji,
  } from "#lib/chat/emoji.js";
  import {
    deserializeMentions,
    mentionAtCaret,
    serializeMentions,
    type Mention,
  } from "#lib/chat/composer-mentions.js";
  import { previewLinkedWork } from "#lib/chat/work-search.js";
  import {
    formatShortcut,
    readSlashCommand,
    toggleFormat,
    type ChatFormat,
  } from "#lib/chat/chat-markdown.js";
  import Icon from "#lib/ui/Icon.svelte";
  import ListCoverGrid from "#lib/lists/ListCoverGrid.svelte";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import Poster from "#lib/work/Poster.svelte";
  import {
    LIST_VISIBILITY_LABEL,
    workCountLabel,
  } from "#lib/constants/list-labels.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { socket } from "#lib/realtime/socket.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import {
    MESSAGE_TEXT_MAX_LENGTH,
    type PickDomain,
    MAX_LINKED_WORKS,
    MAX_SCANNED_LINKS,
  } from "@loomkeep/shared/contracts";
  import { messageLinks } from "@loomkeep/shared/rules";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { tick, untrack } from "svelte";
  import { fade, scale, slide } from "svelte/transition";
  import FormatSelectionBar, {
    selectionBarAt,
    type SelectionBar,
  } from "./FormatSelectionBar.svelte";
  import ChatListPicker from "./ChatListPicker.svelte";
  import ChatPickChip from "./ChatPickChip.svelte";
  import ChatPicker from "./ChatPicker.svelte";
  import ChatPollBuilder from "./ChatPollBuilder.svelte";
  import ChatPollEditor from "./ChatPollEditor.svelte";
  import ChatQuote from "./ChatQuote.svelte";
  import ChatSagaPicker from "./ChatSagaPicker.svelte";
  import ChatEmojiPicker from "./ChatEmojiPicker.svelte";
  import ChatReviewPicker from "./ChatReviewPicker.svelte";
  import ChatWorkPicker from "./ChatWorkPicker.svelte";
  import MarkdownField from "./MarkdownField.svelte";
  import { workKindLabel } from "./conversation-presentation";
  import { quoteOf } from "./quote";

  let {
    conversationId,
    roomy = false,
    peerName,
    editing = null,
    oneditlast,
    oncanceledit,
    replying = null,
    oncancelreply,
    onreplied,
  }: {
    conversationId: string;
    peerName: string;
    editing?: MessageDto | null;
    oncanceledit: () => void;
    /** ↑ in an empty field: edit the last message the viewer sent. */
    oneditlast?: () => void;
    /** The message being answered. */
    replying?: MessageDto | null;
    oncancelreply?: () => void;
    /** A reply was sent: it may answer a message far above. */
    onreplied?: () => void;
    /** On the page, where the thread has wider margins. */
    roomy?: boolean;
  } = $props();

  const v2 = isUiV2();

  export function focus() {
    field?.focus();
  }

  const reduced = prefersReducedMotion();
  const queryClient = useQueryClient();
  const TYPING_EVERY_MS = 3000;
  const COUNTER_FROM = MESSAGE_TEXT_MAX_LENGTH - 200;

  let field = $state<MarkdownField | null>(null);
  let picker = $state<ChatWorkPicker | null>(null);
  let reviewPicker = $state<ChatReviewPicker | null>(null);
  let listPicker = $state<ChatListPicker | null>(null);
  let sagaPicker = $state<ChatSagaPicker | null>(null);
  let wherePicker = $state<ChatWorkPicker | null>(null);
  let pickPicker = $state<{
    handleKey: (event: KeyboardEvent) => boolean;
  } | null>(null);
  let mentionPicker = $state<ChatWorkPicker | null>(null);
  let emojiPicker = $state<ChatEmojiPicker | null>(null);
  let value = $state("");
  // Works mentioned with `#`: the field shows `#Title`, the message stores
  // a token (see serializeMentions).
  let mentions = $state<Mention[]>([]);
  let mentionAt = $state<{ start: number; query: string } | null>(null);
  let dismissedMentionAt = $state<number | null>(null);
  let emojiAt = $state<{ start: number; query: string } | null>(null);
  let dismissedEmojiAt = $state<number | null>(null);
  // What `/reco`, `/review` or `/list` attached: sent as a card with the message.
  type Attachment =
    | { kind: "work"; work: MessageWorkDto }
    | {
        kind: "review";
        review: MyReviewDto & { target: ReviewTargetSummaryDto };
      }
    | { kind: "list"; list: MyListDto }
    | { kind: "saga"; saga: SagaChoice }
    | { kind: "where"; work: MessageWorkDto }
    | {
        kind: "pick";
        domain: PickDomain;
        shared: boolean;
        /** Null while drawing, or with nothing to draw from. */
        work: MessageWorkDto | null;
        /** Null until the draw answers. */
        reel: PickReelWorkDto[] | null;
        mine: number;
        sharedCount: number;
      };
  let attachment = $state<Attachment | null>(null);
  // The /pick reel still turning: what it lands on isn't shown yet.
  let pickRolling = $state(false);
  // `/poll`'s options while one is written; the question is the field's text.
  let pollOptions = $state<PollOptionDraft[] | null>(null);
  // In the V2, written in the poll itself.
  let pollQuestion = $state("");
  // The V2 marks a hidden message beside the field rather than in its text.
  let masked = $state(false);
  const attachedHref = $derived(
    attachment?.kind === "work" ? attachment.work.href : null,
  );
  // Links whose card the writer turned down: they go as plain links.
  let declinedLinks = $state<string[]>([]);
  let highlighted = $state<string | null>(null);
  let selectionBar = $state<SelectionBar | null>(null);
  let lastTypingAt = 0;

  interface Command {
    id: string;
    icon: IconName;
    label: string;
    hint: string;
    /** What it does, in a few words: the V2 leads with it. */
    action: string;
    color: string;
    available: boolean;
    isNew?: boolean;
  }

  // Commands that attach something: a message being edited keeps its own.
  const ATTACHING = ["reco", "review", "list", "poll", "saga", "pick", "where"];

  const COMMANDS: Command[] = [
    {
      id: "spoiler",
      icon: "eye-off",
      label: "/spoiler",
      hint: m.chat_command_spoiler(),
      action: m.chat_action_spoiler(),
      color: "var(--soft)",
      available: true,
    },
    {
      id: "reco",
      icon: "book-open",
      label: "/reco",
      hint: m.chat_command_reco(),
      action: m.chat_action_reco(),
      color: "var(--accent)",
      available: true,
    },
    {
      id: "review",
      icon: "star",
      label: "/review",
      hint: m.chat_command_review(),
      action: m.chat_action_review(),
      color: "var(--accent)",
      available: true,
    },
    {
      id: "list",
      icon: "list",
      label: "/list",
      hint: m.chat_command_list(),
      action: m.chat_action_list(),
      color: "var(--stat-books)",
      available: true,
    },
    {
      id: "poll",
      icon: "stats",
      label: "/poll",
      hint: m.chat_command_poll(),
      action: m.chat_action_poll(),
      color: "var(--stat-music)",
      available: true,
    },
    {
      id: "saga",
      icon: "rows",
      label: "/saga",
      hint: m.chat_command_saga(),
      action: m.chat_action_saga(),
      color: "var(--stat-podcasts)",
      available: true,
    },
    {
      id: "pick",
      icon: "sparkles",
      label: "/pick",
      hint: m.chat_command_pick(),
      action: m.chat_action_pick(),
      color: "var(--accent)",
      available: true,
    },
    {
      id: "where",
      icon: "monitor",
      label: "/where",
      hint: m.chat_command_where(),
      action: m.chat_action_where(),
      color: "var(--stat-games)",
      available: true,
    },
  ];

  // The V2 offers first what is reached for most.
  const V2_ORDER = [
    "reco",
    "where",
    "pick",
    "poll",
    "review",
    "list",
    "saga",
    "spoiler",
  ];
  const OFFERED = v2
    ? V2_ORDER.flatMap((id) => COMMANDS.find((c) => c.id === id) ?? [])
    : COMMANDS;

  $effect(() => {
    const id = conversationId;
    // Drafts keep their mentions as tokens.
    const draft = deserializeMentions(drafts.get(id) ?? "");
    value = draft.text;
    mentions = draft.mentions;
    masked = false;
    untrack(readMask);
    attachment = null;
    pollOptions = null;
    declinedLinks = [];
  });

  let wasEditing = false;
  $effect(() => {
    if (!editing) {
      // Left for a reply, the edited text doesn't go with it.
      if (wasEditing && untrack(() => replying)) setValue("");
      wasEditing = false;
      return;
    }
    wasEditing = true;
    const stored = deserializeMentions(editing.text ?? "");
    masked = v2 && editing.spoiler;
    value = (editing.spoiler && !v2 ? "/spoiler " : "") + stored.text;
    mentions = stored.mentions;
    void tick().then(() => {
      field?.focus();
      field?.select(value.length);
    });
  });

  const commands = $derived.by(() => {
    const typed = /^\/(\w*)$/.exec(value);
    return typed
      ? OFFERED.filter(
          (c) =>
            c.id.startsWith(typed[1].toLowerCase()) &&
            !(editing && ATTACHING.includes(c.id)),
        )
      : [];
  });

  // What follows `/reco `, `/review `, `/list `, `/saga `, `/where ` or
  // `/pick `, while something to attach is being looked for.
  const picking = $derived.by(() => {
    const typed = editing
      ? null
      : /^\/(reco|review|list|saga|where|pick)\s([\s\S]*)$/.exec(value);
    return typed ? { command: typed[1], query: typed[2] } : null;
  });
  /** The `+` is a way out while a command is being chosen or filled in. */
  const commanding = $derived(commands.length > 0 || picking !== null);
  // `/pick` needs a domain: the viewer's, in their order.
  const pickOptions = $derived(
    picking?.command === "pick"
      ? pickChoices(
          orderedDomains(auth.user?.domainOrder),
          isDomainEnabled,
          picking.query,
        )
      : [],
  );
  const emojis = $derived(emojiAt ? findEmoji(emojiAt.query) : []);

  $effect(() => {
    if (!commands.some((c) => c.id === highlighted && c.available)) {
      highlighted = commands.find((c) => c.available)?.id ?? null;
    }
  });

  // What the links will turn into once sent, read once typing pauses: as the
  // API does, the first three cards among the links not turned down — so
  // turning one down brings in the next.
  const links = $derived(messageLinks(value));
  const candidates = $derived(
    links
      .filter((url) => !declinedLinks.includes(url))
      .slice(0, MAX_SCANNED_LINKS),
  );
  const settledLinks = debouncedValue<string[]>(() => candidates, 500, []);
  const previewedLinks = $derived(settledLinks.current);
  const previewQuery = createApiQuery(() => ({
    key: keys.chat.linkPreviews(previewedLinks),
    // One cache entry per link: turning one down doesn't refetch the others.
    fetch: () =>
      Promise.all(
        previewedLinks.map(async (url) => ({
          url,
          work: await queryClient.ensureQueryData({
            queryKey: keys.chat.linkPreview(url),
            queryFn: () => previewLinkedWork(url).catch(() => null),
          }),
        })),
      ),
    enabled: previewedLinks.length > 0,
    keepPreviousData: true,
  }));
  const previews = $derived(
    (previewQuery.data ?? [])
      .filter(
        (preview, index, all) =>
          preview.work !== null &&
          candidates.includes(preview.url) &&
          preview.work.href !== attachedHref &&
          all.findIndex((other) => other.work?.href === preview.work?.href) ===
            index,
      )
      .slice(0, MAX_LINKED_WORKS)
      .map(({ url, work }) => ({ url, work: work as MessageWorkDto })),
  );

  const sendable = $derived(
    pollOptions
      ? pollReady(v2 ? pollQuestion : value, pollOptions)
      : picking === null &&
          (attachment?.kind === "pick"
            ? attachment.work !== null && !pickRolling
            : readSlashCommand(value).text.length > 0 || attachment !== null),
  );

  const sendMut = createApiMutation(() => ({
    mutate: (body: SendMessageBody) =>
      editing
        ? editMessage(editing.id, {
            text: body.text ?? "",
            spoiler: body.spoiler,
            skipLinks: body.skipLinks,
          })
        : sendMessage(conversationId, body),
    onSuccess: (message) => {
      queryClient.setQueryData<MessagePages>(
        keys.chat.messages(conversationId),
        (data) => upsertMessage(data, message),
      );
      if (editing) {
        oncanceledit();
      } else {
        oncancelreply?.();
        if (message.replyTo) onreplied?.();
      }
      attachment = null;
      pollOptions = null;
      declinedLinks = [];
      mentions = [];
      masked = false;
      setAside = "";
      setValue("");
    },
    errorToast: true,
  }));

  function setValue(next: string) {
    value = next;
    saveDraft();
  }

  // What was being written when "+" opened the commands: it comes back once
  // something is attached, or nothing is.
  let setAside = $state("");

  function toggleCommands() {
    if (commanding) return leaveCommand();
    setAside = value;
    setValue("/");
    focusEnd();
  }

  function leaveCommand() {
    const back = setAside;
    setAside = "";
    setValue(back);
    if (back) focusEnd();
  }

  function focusEnd() {
    void tick().then(() => {
      field?.focus();
      field?.select(value.length);
    });
  }

  function saveDraft() {
    const text = serializeMentions(setAside || value, mentions);
    drafts.set(
      conversationId,
      masked && text.trim() ? `/spoiler ${text}` : text,
    );
  }

  function readMention() {
    const caret =
      field?.hasFocus() && picking === null && commands.length === 0
        ? field.selection().start
        : null;
    const found = caret === null ? null : mentionAtCaret(value, caret);
    mentionAt = found && found.start !== dismissedMentionAt ? found : null;
    if (!found) dismissedMentionAt = null;

    const emoji = caret === null ? null : emojiAtCaret(value, caret);
    emojiAt = emoji && emoji.start !== dismissedEmojiAt ? emoji : null;
    if (!emoji) dismissedEmojiAt = null;
  }

  function insertEmoji(emoji: Emoji) {
    if (!emojiAt || !field) return;
    const caret = field.selection().start;
    const inserted = `${emoji.emoji} `;
    const at = emojiAt.start;
    setValue(value.slice(0, at) + inserted + value.slice(caret));
    emojiAt = null;
    void tick().then(() => {
      field?.focus();
      field?.select(at + inserted.length);
    });
  }

  function insertMention(work: MessageWorkDto) {
    if (!mentionAt || !field) return;
    const caret = field.selection().start;
    const inserted = `#${work.title} `;
    if (!mentions.some((mention) => mention.title === work.title)) {
      mentions = [...mentions, { title: work.title, href: work.href }];
    }
    const at = mentionAt.start;
    setValue(value.slice(0, at) + inserted + value.slice(caret));
    mentionAt = null;
    // The caret lands right after `#Title `, which reads as a new search:
    // this one is done.
    dismissedMentionAt = at;
    void tick().then(() => {
      field?.focus();
      field?.select(at + inserted.length);
    });
  }

  function send() {
    if (!sendable || sendMut.loading) return;

    if (pollOptions) {
      sendMut.mutate({
        replyTo: replying?.id,
        poll: {
          question: (v2 ? pollQuestion : value).trim(),
          options: pollOptions
            .filter((option) => option.work || option.text.trim())
            .map((option) =>
              option.work
                ? { work: option.work.href }
                : { text: option.text.trim() },
            ),
        },
      });
      return;
    }

    const { text, spoiler } = readSlashCommand(
      serializeMentions(value, mentions),
    );
    sendMut.mutate({
      replyTo: replying?.id,
      saga:
        attachment?.kind === "saga"
          ? { domain: attachment.saga.domain, key: attachment.saga.key }
          : undefined,
      where: attachment?.kind === "where" ? attachment.work.href : undefined,
      pick:
        attachment?.kind === "pick" && attachment.work
          ? {
              domain: attachment.domain,
              shared: attachment.shared,
              work: attachment.work.href,
            }
          : undefined,
      text: text || undefined,
      spoiler: spoiler || masked,
      work: attachedHref ?? undefined,
      review: attachment?.kind === "review" ? attachment.review.id : undefined,
      list: attachment?.kind === "list" ? attachment.list.id : undefined,
      skipLinks: declinedLinks.some((url) => links.includes(url))
        ? declinedLinks.filter((url) => links.includes(url))
        : undefined,
    });
  }

  function attach(next: Attachment) {
    attachment = next;
    leaveCommand();
    field?.focus();
  }

  const drawMut = createApiMutation(() => ({
    mutate: (args: { domain: PickDomain; shared: boolean }) =>
      drawPick(conversationId, args),
    onSuccess: (result, args) => {
      // A later draw (another scope, another go) wins over this one.
      if (attachment?.kind !== "pick" || attachment.domain !== args.domain) {
        return;
      }
      attachment = {
        ...attachment,
        shared: args.shared,
        work: result.work,
        reel: result.reel,
        mine: result.mine,
        sharedCount: result.shared,
      };
    },
    onError: () => {
      if (attachment?.kind === "pick") attachment = { ...attachment, reel: [] };
    },
    errorToast: true,
  }));

  function draw(domain: PickDomain, shared: boolean) {
    attachment = {
      kind: "pick",
      domain,
      shared,
      work: null,
      reel: null,
      mine: attachment?.kind === "pick" ? attachment.mine : 0,
      sharedCount: attachment?.kind === "pick" ? attachment.sharedCount : 0,
    };
    drawMut.mutate({ domain, shared });
  }

  function startPick(choice: PickChoice) {
    setValue("");
    draw(choice.domain, false);
    field?.focus();
  }

  function pick(command: Command) {
    if (!command.available) return;

    if (command.id === "poll") {
      attachment = null;
      pollOptions = [
        { text: "", work: null },
        { text: "", work: null },
      ];
      pollQuestion = "";
      leaveCommand();
      field?.focus();
      return;
    }

    if (command.id === "spoiler" && v2) {
      masked = true;
      leaveCommand();
      focusEnd();
      return;
    }

    if (command.id === "spoiler") {
      const written = setAside;
      setAside = "";
      setValue(`/spoiler ${written}`);
    } else {
      setValue(`/${command.id} `);
    }
    focusEnd();
  }

  function format(kind: ChatFormat) {
    if (!field) return;
    const { start: selectionStart, end: selectionEnd } = field.selection();
    if (selectionStart === selectionEnd) return;
    mentionAt = null;

    const next = toggleFormat(value, selectionStart, selectionEnd, kind);
    setValue(next.value);
    void tick().then(() => {
      field?.focus();
      field?.select(next.start, next.end);
      placeSelectionBar();
    });
  }

  function placeSelectionBar() {
    readMention();
    selectionBar = selectionBarAt(field, value);
  }

  /** `/spoiler ` typed or kept in a draft becomes the mark beside the field. */
  function readMask(): boolean {
    const text = v2 ? /^\/spoiler\s([\s\S]*)$/.exec(value)?.[1] : undefined;
    if (text === undefined) return false;
    masked = true;
    value = text;
    return true;
  }

  function announceTyping() {
    const now = Date.now();
    if (now - lastTypingAt < TYPING_EVERY_MS) return;
    lastTypingAt = now;
    socket.emit("chat-typing", { conversationId });
  }

  function oninput() {
    const completed =
      field && completeShortcode(value, field.selection().start);
    if (completed) {
      value = completed.value;
      void tick().then(() => field?.select(completed.caret));
    }
    if (readMask()) focusEnd();
    // The "/" erased by hand.
    if (value === "" && setAside) leaveCommand();
    saveDraft();
    placeSelectionBar();
    if (value.trim()) announceTyping();
  }

  let commandList = $state<HTMLElement | null>(null);

  /** How many commands stand side by side, which the room decides. */
  function commandColumns(): number {
    const items = [...(commandList?.children ?? [])] as HTMLElement[];
    return (
      items.filter((item) => item.offsetTop === items[0].offsetTop).length || 1
    );
  }

  function onkeydown(event: KeyboardEvent) {
    if (picking?.command === "reco" && picker?.handleKey(event)) return;
    if (picking?.command === "review" && reviewPicker?.handleKey(event)) {
      return;
    }
    if (picking?.command === "list" && listPicker?.handleKey(event)) return;
    if (picking?.command === "saga" && sagaPicker?.handleKey(event)) return;
    if (picking?.command === "where" && wherePicker?.handleKey(event)) return;
    if (picking?.command === "pick") {
      if (pickPicker?.handleKey(event)) return;
      // `/pick` alone is no message: a domain has to be picked.
      if (event.key === "Enter") {
        event.preventDefault();
        return;
      }
    }
    if (mentionAt && mentionPicker?.handleKey(event)) return;
    if (emojiAt && emojis.length > 0 && emojiPicker?.handleKey(event)) {
      return;
    }

    if (commands.length > 0) {
      const available = commands.filter((c) => c.available);
      const index = available.findIndex((c) => c.id === highlighted);

      const columns = commandColumns();
      const steps: Record<string, number> = {
        ArrowDown: columns,
        ArrowUp: -columns,
        ...(columns > 1 ? { ArrowRight: 1, ArrowLeft: -1 } : {}),
      };
      const step = steps[event.key];

      if (step) {
        event.preventDefault();
        const count = available.length;
        highlighted =
          available[(((index + step) % count) + count) % count]?.id ?? null;
        return;
      }

      if ((event.key === "Enter" || event.key === "Tab") && index !== -1) {
        event.preventDefault();
        pick(available[index]);
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        leaveCommand();
        return;
      }
    }

    const mod = event.ctrlKey || event.metaKey;
    const shortcut = formatShortcut(event);

    if (shortcut) {
      event.preventDefault();
      format(shortcut);
    } else if (
      event.key === "ArrowUp" &&
      value === "" &&
      !editing &&
      !mod &&
      !event.altKey
    ) {
      event.preventDefault();
      oneditlast?.();
    } else if (event.key === "Backspace" && value === "" && attachment) {
      event.preventDefault();
      attachment = null;
    } else if (
      event.key === "Backspace" &&
      masked &&
      field?.selection().start === 0 &&
      field.selection().end === 0
    ) {
      event.preventDefault();
      masked = false;
      saveDraft();
    } else if (event.key === "Escape" && pollOptions) {
      event.preventDefault();
      pollOptions = null;
    } else if (event.key === "Escape" && editing) {
      event.preventDefault();
      masked = false;
      setValue("");
      oncanceledit();
    } else if (event.key === "Escape" && replying) {
      event.preventDefault();
      // The panel around the thread would close on it too.
      event.stopPropagation();
      oncancelreply?.();
    } else if (event.key === "Enter" && !event.shiftKey && !layout.compact) {
      // On a phone, Enter is a new line: the send button is right there.
      event.preventDefault();
      send();
    }
  }
</script>

<div
  class="border-border v2:border-t-0 v2:pt-1.5 relative shrink-0 border-t px-3 pt-2.5 pb-3 {roomy
    ? 'v2:px-7 v2:pb-5'
    : ''}">
  {#if editing}
    <div
      transition:fade={{ duration: reduced ? 0 : 150 }}
      class="text-accent mb-1.5 flex items-center gap-2 px-1 text-xs font-semibold">
      <Icon name="edit" class="h-3.5 w-3.5" />
      {m.chat_editing()}
      <button
        type="button"
        class="btn-icon ml-auto h-6 w-6"
        aria-label={m.common_cancel()}
        onclick={() => {
          masked = false;
          setValue("");
          oncanceledit();
        }}>
        <Icon name="x" class="h-3.5 w-3.5" />
      </button>
    </div>
  {/if}

  {#if replying}
    <div
      transition:slide={{ duration: reduced ? 0 : 180 }}
      class="bg-surface-2 border-accent mb-2 flex items-center gap-2.5 rounded-lg border-l-[3px] py-1.5 pr-1.5 pl-3">
      <ChatQuote
        quote={quoteOf(replying)}
        label={replying.mine
          ? m.chat_replying_to_yourself()
          : m.chat_replying_to({ name: peerName })} />
      <button
        type="button"
        class="btn-icon h-8 w-8 shrink-0"
        aria-label={m.chat_reply_cancel()}
        onclick={() => oncancelreply?.()}>
        <Icon name="x" class="h-3.5 w-3.5" />
      </button>
    </div>
  {/if}

  {#snippet chip(
    images: (string | null)[],
    title: string,
    detail: string,
    removeLabel: string,
    onremove: () => void,
    linked: boolean,
  )}
    <div
      transition:scale={{ duration: reduced ? 0 : 150, start: 0.97 }}
      class="v2:bg-surface-2 v2:border-transparent mb-2 flex items-center gap-2.5 rounded-xl border px-2 py-1.5 text-sm
        {linked ? 'border-border border-dashed' : 'border-accent bg-accent/10'}"
      style="transform-origin: bottom left;">
      <span class="v2:w-8 w-5.5 shrink-0 overflow-hidden rounded-sm">
        {#if images.length > 1}
          <ListCoverGrid
            images={images.filter((src) => src !== null)}
            {title} />
        {:else}
          <Poster src={images[0] ?? null} {title} alt="" caption={false} />
        {/if}
      </span>
      {#if isUiV2()}
        <span class="min-w-0 flex-1 leading-snug">
          <b class="block truncate font-semibold">{title}</b>
          <span class="text-dim block truncate">
            {linked ? m.chat_link_card({ detail }) : detail}
          </span>
        </span>
      {:else}
        <span class="min-w-0 flex-1 truncate">
          {#if linked}
            <span
              class="text-dim text-micro mr-1 font-mono font-bold tracking-wider uppercase">
              {m.chat_link_preview()}
            </span>
          {/if}
          <b class="font-semibold">{title}</b>
          <span class="text-dim">· {detail}</span>
        </span>
      {/if}
      <button
        type="button"
        class="btn-icon h-7 w-7"
        aria-label={removeLabel}
        onclick={onremove}>
        <Icon name="x" class="h-3.5 w-3.5" />
      </button>
    </div>
  {/snippet}

  {#if attachment?.kind === "work"}
    {@render chip(
      [attachment.work.imageUrl],
      attachment.work.title,
      workKindLabel(attachment.work.kind),
      m.chat_reco_remove(),
      () => (attachment = null),
      false,
    )}
  {:else if attachment?.kind === "review"}
    {@render chip(
      [attachment.review.target.imageUrl],
      reviewedTitle(attachment.review.target),
      `${m.chat_review_mine()} · ${ratingLabel(attachment.review.rating)}/10`,
      m.chat_review_remove(),
      () => (attachment = null),
      false,
    )}
  {:else if attachment?.kind === "list"}
    {@render chip(
      attachment.list.previewImageUrls,
      attachment.list.title,
      `${workCountLabel(attachment.list.itemCount)} · ${LIST_VISIBILITY_LABEL[attachment.list.visibility]}`,
      m.chat_list_remove(),
      () => (attachment = null),
      false,
    )}
  {:else if attachment?.kind === "saga"}
    {@render chip(
      [attachment.saga.imageUrl],
      attachment.saga.title,
      `${DOMAINS[attachment.saga.domain].label} · ${attachment.saga.seen}/${attachment.saga.released}`,
      m.chat_saga_remove(),
      () => (attachment = null),
      false,
    )}
  {:else if attachment?.kind === "where"}
    {@render chip(
      [attachment.work.imageUrl],
      attachment.work.title,
      m.chat_where_attached(),
      m.chat_reco_remove(),
      () => (attachment = null),
      false,
    )}
  {:else if attachment?.kind === "pick"}
    {@const drawn = attachment}
    <ChatPickChip
      domain={drawn.domain}
      shared={drawn.shared}
      work={drawn.work}
      reel={drawn.reel ?? []}
      bind:rolling={pickRolling}
      mine={drawn.mine}
      sharedCount={drawn.sharedCount}
      drawing={drawMut.loading || drawn.reel === null}
      onscope={(shared) => draw(drawn.domain, shared)}
      onreroll={() => draw(drawn.domain, drawn.shared)}
      onremove={() => (attachment = null)} />
  {/if}
  {#if pollOptions && v2}
    <ChatPollEditor
      bind:question={pollQuestion}
      bind:options={pollOptions}
      busy={sendMut.loading}
      onsend={send}
      oncancel={async () => {
        pollOptions = null;
        await tick();
        field?.focus();
      }} />
  {:else if pollOptions}
    <ChatPollBuilder
      bind:options={pollOptions}
      oncancel={() => {
        pollOptions = null;
        field?.focus();
      }} />
  {/if}
  {#each previews as preview (preview.url)}
    {@render chip(
      [preview.work.imageUrl],
      preview.work.title,
      workKindLabel(preview.work.kind),
      m.chat_link_preview_remove(),
      () => (declinedLinks = [...declinedLinks, preview.url]),
      true,
    )}
  {/each}

  <div
    class="flex items-end {v2 && pollOptions ? 'hidden' : ''} {v2
      ? 'bg-surface-2 relative gap-1 rounded-2xl p-1.25'
      : 'gap-2'}">
    {#if v2 && !editing && !pollOptions}
      <button
        type="button"
        class="btn-icon h-10.5 w-10.5 rounded-[10px]"
        aria-label={m.chat_commands_open()}
        title={m.chat_commands_open()}
        aria-expanded={commanding}
        onmousedown={(event) => event.preventDefault()}
        onclick={toggleCommands}>
        <Icon
          name="plus"
          class="h-5 w-5 transition-transform duration-150 motion-reduce:transition-none {commanding
            ? 'rotate-45'
            : ''}" />
      </button>
    {/if}
    {#if masked}
      <button
        type="button"
        transition:scale={{ duration: reduced ? 0 : 150, start: 0.9 }}
        class="bg-btn/17 text-accent hover:bg-btn/25 mb-0.75 flex h-9 shrink-0 items-center gap-2 rounded-[10px] pr-2 pl-3 text-[0.90625rem] font-semibold transition-colors duration-150"
        aria-label={m.chat_hidden_remove()}
        title={m.chat_hidden_remove()}
        onclick={() => {
          masked = false;
          saveDraft();
          field?.focus();
        }}>
        <Icon name="eye-off" class="h-4 w-4" />
        {m.chat_hidden()}
        <Icon name="x" class="h-3.5 w-3.5" />
      </button>
    {/if}
    <div class="min-w-0 flex-1 {v2 ? 'px-1.5 py-2.25' : 'relative'}">
      {#if picking?.command === "reco"}
        <ChatWorkPicker
          bind:this={picker}
          query={picking.query}
          onpick={(work) => attach({ kind: "work", work })}
          oncancel={leaveCommand} />
      {:else if picking?.command === "review"}
        <ChatReviewPicker
          bind:this={reviewPicker}
          query={picking.query}
          onpick={(review) =>
            review.target &&
            attach({
              kind: "review",
              review: { ...review, target: review.target },
            })}
          oncancel={leaveCommand} />
      {:else if picking?.command === "list"}
        <ChatListPicker
          bind:this={listPicker}
          query={picking.query}
          {peerName}
          onpick={(list) =>
            listShareable(list) && attach({ kind: "list", list })}
          oncancel={leaveCommand} />
      {:else if picking?.command === "saga"}
        <ChatSagaPicker
          bind:this={sagaPicker}
          query={picking.query}
          onpick={(saga) => attach({ kind: "saga", saga })}
          oncancel={leaveCommand} />
      {:else if picking?.command === "where"}
        <ChatWorkPicker
          bind:this={wherePicker}
          query={picking.query}
          kinds={WHERE_KINDS}
          onpick={(work) => attach({ kind: "where", work })}
          oncancel={leaveCommand} />
      {:else if picking?.command === "pick"}
        <ChatPicker
          bind:this={pickPicker}
          items={pickOptions}
          key={(choice) => choice.name}
          label={m.chat_pick_choose()}
          title={m.chat_pick_choose()}
          empty={m.chat_pick_empty()}
          onpick={startPick}
          oncancel={leaveCommand}>
          {#snippet row(choice)}
            <span
              class="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
              style:background-color={`color-mix(in srgb, ${DOMAINS[choice.domain].accent} 18%, transparent)`}
              style:color={DOMAINS[choice.domain].accent}>
              <Icon name={DOMAINS[choice.domain].icon} class="h-4 w-4" />
            </span>
            <span class="min-w-0">
              <span class="v2:text-base block text-sm font-semibold">
                {v2 ? choice.label : `/pick ${choice.name}`}
              </span>
              <span class="text-dim v2:text-soft v2:text-sm block text-xs">
                {v2 ? choice.pile : `${choice.label} · ${choice.pile}`}
              </span>
            </span>
          {/snippet}
        </ChatPicker>
      {/if}
      {#if emojiAt && emojis.length > 0}
        <ChatEmojiPicker
          bind:this={emojiPicker}
          {emojis}
          query={emojiAt.query}
          onpick={insertEmoji}
          oncancel={() => {
            dismissedEmojiAt = emojiAt?.start ?? null;
            emojiAt = null;
          }} />
      {/if}
      {#if mentionAt}
        <ChatWorkPicker
          bind:this={mentionPicker}
          query={mentionAt.query}
          holdsEnter={false}
          onpick={insertMention}
          oncancel={() => {
            dismissedMentionAt = mentionAt?.start ?? null;
            mentionAt = null;
          }} />
      {/if}
      {#if commands.length > 0 && v2}
        <div
          transition:scale={{ duration: reduced ? 0 : 150, start: 0.97 }}
          class="bg-surface-2 @container absolute inset-x-0 bottom-full z-30 mb-3 rounded-[18px] p-2 shadow-[0_18px_50px_rgb(0_0_0/0.4)]"
          style="transform-origin: bottom left;">
          <div
            bind:this={commandList}
            role="listbox"
            aria-label={m.chat_commands()}
            class="grid gap-1 @min-[25rem]:grid-cols-2">
            {#each commands as command (command.id)}
              <button
                type="button"
                role="option"
                aria-selected={highlighted === command.id}
                class="group/command flex items-center gap-3 rounded-[13px] p-2 text-left transition-colors duration-150 {highlighted ===
                command.id
                  ? 'bg-(--surface-2-hover)'
                  : ''}"
                onmousedown={(e) => e.preventDefault()}
                onmouseenter={() => (highlighted = command.id)}
                onclick={() => pick(command)}>
                <span
                  class="grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover/command:scale-108 motion-reduce:transition-none"
                  style:color={command.color}
                  style:background={`color-mix(in srgb, ${command.color} 16%, transparent)`}>
                  <Icon name={command.icon} class="h-5 w-5" />
                </span>
                <span class="min-w-0">
                  <b class="block truncate text-[0.96875rem] leading-5">
                    {command.action}
                  </b>
                  <span class="text-dim text-[0.84375rem]">
                    {command.label}
                  </span>
                </span>
              </button>
            {/each}
          </div>
        </div>
      {:else if commands.length > 0}
        <div
          transition:scale={{ duration: reduced ? 0 : 150, start: 0.97 }}
          role="listbox"
          aria-label={m.chat_commands()}
          class="border-border bg-surface absolute inset-x-0 bottom-full z-30 mb-2 rounded-xl border p-1.5 shadow-xl"
          style="transform-origin: bottom left;">
          {#each commands as command (command.id)}
            <button
              type="button"
              role="option"
              aria-selected={highlighted === command.id}
              aria-disabled={!command.available}
              class="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-150
                {highlighted === command.id ? 'bg-surface-2' : ''}
                {command.available ? '' : 'cursor-default opacity-50'}"
              onmousedown={(e) => e.preventDefault()}
              onclick={() => pick(command)}>
              <span
                class="bg-surface-2 grid h-8 w-8 shrink-0 place-items-center rounded-lg">
                <Icon name={command.icon} class="h-4 w-4" />
              </span>
              <span class="min-w-0">
                <span class="flex items-center gap-1.5 text-sm font-semibold">
                  {command.label}{#if command.isNew}<NewBadge />{/if}
                </span>
                <span class="text-dim block text-xs">{command.hint}</span>
              </span>
            </button>
          {/each}
        </div>
      {/if}

      <MarkdownField
        bind:this={field}
        bind:value
        label={m.chat_message_label()}
        placeholder={pollOptions
          ? m.chat_poll_question()
          : v2
            ? attachment?.kind === "pick"
              ? m.chat_pick_word()
              : m.chat_write_to({ name: peerName })
            : m.chat_composer_placeholder({ name: peerName })}
        {mentions}
        maxLength={MESSAGE_TEXT_MAX_LENGTH}
        class="selection:bg-accent/30 block w-full {v2
          ? 'text-base leading-normal'
          : 'border-border focus-within:border-accent bg-bg rounded-[1.2rem] border px-3.5 py-2 text-sm leading-relaxed transition-colors duration-150'}
          {layout.compact ? 'text-base' : ''}"
        {oninput}
        onselect={placeSelectionBar}
        {onkeydown}
        onblur={() => {
          selectionBar = null;
          mentionAt = null;
          emojiAt = null;
        }} />
    </div>
    <button
      type="button"
      class="bg-btn text-btn-fg v2:h-10.5 v2:w-10.5 v2:rounded-[10px] v2:enabled:hover:scale-100 grid h-10 w-10 shrink-0 place-items-center rounded-full transition-[opacity,transform] duration-150 enabled:hover:scale-105 disabled:opacity-35 motion-reduce:transition-none"
      aria-label={m.common_send()}
      disabled={!sendable || sendMut.loading}
      onclick={send}>
      <Icon name="send" class="h-4.5 w-4.5" />
    </button>
  </div>

  {#if value.length > COUNTER_FROM}
    <p class="text-warning text-micro v2:font-sans mt-1 text-right font-mono">
      {value.length} / {MESSAGE_TEXT_MAX_LENGTH}
    </p>
  {/if}
</div>

{#if selectionBar}
  <FormatSelectionBar bar={selectionBar} onformat={format} />
{/if}
