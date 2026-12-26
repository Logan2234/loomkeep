<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import CommentComposer, { type CommentDraft } from "./CommentComposer.svelte";
  import CommentMenuItems, {
    type CommentActions,
  } from "./CommentMenuItems.svelte";
  import CommentActionRow from "./CommentActionRow.svelte";
  import CommentCard from "./CommentCard.svelte";
  import CommentEmotePicker from "./CommentEmotePicker.svelte";
  import type { CommentDto } from "#lib/api/generated/contracts.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import { inView } from "#lib/actions/inView.js";

  import { keys } from "#lib/api/keys.js";

  import { Cooldown } from "#lib/ui/cooldown.svelte.js";

  import {
    createComment,
    deleteComment,
    getCommentReplies,
    getComments,
    reactToComment,
    reportComment,
    unreactToComment,
    updateComment,
  } from "#lib/api/client.js";
  import { resolveApiError } from "#lib/api/errors.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Drawer from "#lib/ui/Drawer.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { onRealtimeEvent } from "#lib/realtime/socket.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import {
    type Emote,
    type WorkTargetType,
    type ReportCategory,
    type ReportMotif,
  } from "@loomkeep/shared/enums";
  import { type PagedResult } from "@loomkeep/shared/contracts";
  import {
    createInfiniteQuery,
    createMutation,
    useQueryClient,
    type InfiniteData,
  } from "@tanstack/svelte-query";
  import { tick } from "svelte";
  import { fly } from "svelte/transition";
  import CommentShareModal from "../chat/CommentShareModal.svelte";
  import Icon from "../ui/Icon.svelte";
  import { deferUndoable } from "../ui/deferred-action.js";
  import { SvelteSet } from "svelte/reactivity";
  import ReportModal from "../reports/ReportModal.svelte";

  let {
    targetType,
    targetId,
    canParticipate = false,
    focusCommentId = null,
    showSpoilers = false,
    seriesHref = null,
    unreadAfter = null,
    onmarkunread,
    share = null,
  }: {
    targetType: WorkTargetType;
    targetId: string;
    /** Reading is public; writing, replying and reacting require tracking. */
    canParticipate?: boolean;
    /** The comment addressed by a notification link, when already in the page. */
    focusCommentId?: string | null;
    showSpoilers?: boolean;
    /** A series' discussion: what an episode code means by default. */
    seriesHref?: string | null;
    /** Messages: up to when the viewer had read, for the "new" line. */
    unreadAfter?: string | null;
    /** Messages: unread again from this comment on. */
    onmarkunread?: (comment: CommentDto) => void;
    /** Messages: the work a comment shared with a friend links to. */
    share?: { title: string; href: string } | null;
  } = $props();

  const v2 = isUiV2();

  const queryClient = useQueryClient();
  const reduced = prefersReducedMotion();
  const key = $derived(keys.comments.thread(targetType, targetId));
  const countKey = $derived(keys.comments.count(targetType, targetId));

  let feed = $state<HTMLDivElement | null>(null);

  const query = createInfiniteQuery<
    PagedResult<CommentDto>,
    Error,
    InfiniteData<PagedResult<CommentDto>>,
    typeof key,
    number
  >(() => ({
    queryKey: key,
    queryFn: ({ pageParam }) => getComments(targetType, targetId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, allPages) =>
      last.hasMore ? allPages.length + 1 : undefined,
  }));

  // EventsGateway pushes comment and reaction changes while the thread is open.
  $effect(() => {
    const off = onRealtimeEvent("comment-changed", (event) => {
      if (event.targetType !== targetType || event.targetId !== targetId) {
        return;
      }
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: countKey });
    });
    return () => {
      off();
    };
  });

  // Shown as deleted while their undo toast shows, then deleted for real.
  const removedCommentIds = new SvelteSet<string>();
  function shownAs(c: CommentDto): CommentDto {
    return removedCommentIds.has(c.id)
      ? { ...c, deleted: true, text: null }
      : c;
  }

  const comments = $derived(
    (query.data?.pages.flatMap((p) => p.items) ?? []).map(shownAs),
  );

  $effect(() => {
    if (!focusCommentId || !query.data) return;
    const id = focusCommentId;
    void tick().then(() => {
      const target = document.getElementById(`comment-${id}`);
      // Older than the pages loaded (a search result): read back until it's
      // there. Each page re-runs this effect.
      if (!target) {
        if (query.hasNextPage && !query.isFetchingNextPage) {
          void query.fetchNextPage();
        }
        return;
      }
      // Lit for a moment, as a message found in a conversation.
      highlightedId = id;
      setTimeout(() => {
        if (highlightedId === id) highlightedId = null;
      }, 1600);
      target.scrollIntoView({
        block: "center",
      });
    });
  });
  // A deleted top-level comment only earns its tombstone when it still has
  // replies to keep attached; with none, there's nothing left to preserve so
  // it's simply dropped. A deleted reply never has children of its own, so
  // it's always dropped — no tombstone case applies to it. Read from
  // replyCount, not the embedded preview, which is only the thread's tail.
  const visibleComments = $derived(
    comments
      .filter((c) => !(c.deleted && c.replyCount === 0))
      .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)),
  );

  let latestCommentId: string | null = null;
  let showJumpToLatest = $state(false);
  let shouldPinToLatest = false;
  // Read before a new comment renders: measured after, its own height
  // would count as distance from the bottom.
  let atBottom = true;
  let feedContent = $state<HTMLDivElement | null>(null);

  $effect(() => {
    const latest = visibleComments.at(-1)?.id;
    if (!feed || !latest || focusCommentId) return;

    if (shouldPinToLatest || latestCommentId === null || atBottom) {
      void tick().then(() => {
        if (feed) {
          feed.scrollTop = feed.scrollHeight;
          showJumpToLatest = false;
          shouldPinToLatest = false;
        }
      });
    }
    latestCommentId = latest;
  });

  // Replies beyond the preview each list page embeds: fetched on demand from
  // /comments/{id}/replies, newest page first, accumulated per comment.
  let loadedReplies = $state<Map<string, CommentDto[]>>(new Map());
  let nextReplyPage = $state<Map<string, number>>(new Map());
  let loadingReplies = $state<Set<string>>(new Set());

  /**
   * What to render under a comment: the embedded preview until "earlier
   * replies" is used, then the accumulated pages — with the latest preview
   * merged back in on every poll, so a reply posted meanwhile shows up
   * without collapsing the thread.
   */
  function repliesOf(c: CommentDto): CommentDto[] {
    const loaded = loadedReplies.get(c.id);
    if (!loaded) return c.replies.map(shownAs);

    const byId = new Map([...loaded, ...c.replies].map((r) => [r.id, r]));
    return [...byId.values()]
      .map(shownAs)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async function expandReplies(id: string) {
    if (loadingReplies.has(id)) return;
    loadingReplies = new Set(loadingReplies).add(id);

    await runOrToast(async () => {
      const page = nextReplyPage.get(id) ?? 1;
      const result = await getCommentReplies(id, page);
      const merged = [...(loadedReplies.get(id) ?? []), ...result.items];
      loadedReplies = new Map(loadedReplies).set(id, merged);
      nextReplyPage = new Map(nextReplyPage).set(id, page + 1);
    });

    const next = new Set(loadingReplies);
    next.delete(id);
    loadingReplies = next;
  }

  /** Runs an action, its failure told in a toast; whether it went through. */
  async function runOrToast(action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action();
      return true;
    } catch (err) {
      toast.error(resolveApiError(err));
      return false;
    }
  }

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: key });
    void queryClient.invalidateQueries({ queryKey: countKey });
  }

  async function loadOlder(): Promise<void> {
    if (!query.hasNextPage || query.isFetchingNextPage) return;

    const scrollTop = feed?.scrollTop ?? 0;
    const scrollHeight = feed?.scrollHeight ?? 0;
    await query.fetchNextPage();
    await tick();

    if (feed) {
      feed.scrollTop = scrollTop + feed.scrollHeight - scrollHeight;
      updateJumpToLatest();
    }
  }

  function updateJumpToLatest() {
    if (!feed) return;
    const distance = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
    atBottom = distance < 80;
    showJumpToLatest = distance > 160;
  }

  // Images and reply previews can grow the feed after a comment arrived:
  // the bottom stays in view if it was.
  $effect(() => {
    if (!feed || !feedContent) return;
    const el = feed;
    const observer = new ResizeObserver(() => {
      if (atBottom && !focusCommentId) el.scrollTop = el.scrollHeight;
    });
    observer.observe(feedContent);
    return () => observer.disconnect();
  });

  function scrollToBottom() {
    if (!feed) return;
    feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
    showJumpToLatest = false;
  }

  const createMut = createMutation(() => ({
    mutationFn: createComment,
    onSuccess: invalidate,
  }));
  const updateMut = createMutation(() => ({
    mutationFn: (vars: {
      id: string;
      text: string;
      spoilerTag?: boolean;
      mentions?: { userId: string; start: number }[];
    }) =>
      updateComment(vars.id, {
        text: vars.text,
        spoilerTag: vars.spoilerTag,
        mentions: vars.mentions,
      }),
    onSuccess: invalidate,
  }));
  const deleteMut = createMutation(() => ({
    mutationFn: deleteComment,
    onSuccess: invalidate,
    onError: (err: unknown, id: string) => {
      removedCommentIds.delete(id);
      toast.error(resolveApiError(err));
    },
  }));
  const reactMut = createMutation(() => ({
    mutationFn: (vars: { id: string; emote: Emote }) =>
      reactToComment(vars.id, vars.emote),
    onSuccess: invalidate,
  }));
  const unreactMut = createMutation(() => ({
    mutationFn: unreactToComment,
    onSuccess: invalidate,
  }));

  let replyToId = $state<string | null>(null);
  let editingId = $state<string | null>(null);
  let revealed = $state<Set<string>>(new Set());
  let reportingId = $state<string | null>(null);
  const reportingSubject = $derived.by(() => {
    const comment = [...comments, ...comments.flatMap(repliesOf)].find(
      (c) => c.id === reportingId,
    );
    if (!comment) return undefined;
    return {
      title: comment.author?.displayName ?? m.comment_report_title(),
      detail: comment.text,
    };
  });

  // Long press (touch): its actions in a sheet, as for a message in
  // Messages, where the hover pills can't show.
  let focusedId = $state<string | null>(null);
  let highlightedId = $state<string | null>(null);
  let sharing = $state<CommentDto | null>(null);

  // The "new" line, as in a conversation: above the first comment — or the
  // comment whose replies — someone else wrote since the viewer last read.
  // Placed once, so reading the discussion doesn't take it away at once.
  let unreadFrom = $state<string | null>(null);
  let unreadPlaced = false;

  function unreadThreadOf(after: string): string | null {
    const newer = (c: CommentDto) =>
      c.author?.id !== auth.user?.id && c.createdAt > after;
    return (
      visibleComments.find((c) => newer(c) || repliesOf(c).some(newer))?.id ??
      null
    );
  }

  $effect(() => {
    if (unreadPlaced || !query.data) return;
    unreadPlaced = true;
    if (!unreadAfter) return;
    unreadFrom = unreadThreadOf(unreadAfter);
    if (!unreadFrom) return;
    // Opens on the line, once the feed went to its bottom and laid out.
    void tick().then(() =>
      requestAnimationFrame(() => {
        const line = feed?.querySelector("[data-unread-line]");
        if (!line) return;
        atBottom = false;
        line.scrollIntoView({ block: "center" });
      }),
    );
  });

  function markUnread(comment: CommentDto) {
    onmarkunread?.(comment);
    unreadFrom = unreadThreadOf(
      new Date(Date.parse(comment.createdAt) - 1).toISOString(),
    );
  }
  const focused = $derived.by(() => {
    if (!focusedId) return null;
    for (const c of visibleComments) {
      if (c.id === focusedId) return { comment: c, isReply: false };
      const reply = repliesOf(c).find((r) => r.id === focusedId);
      if (reply) return { comment: reply, isReply: true };
    }
    return null;
  });

  const allowSpoilerTag = $derived(targetType !== "MUSIC");

  // Anti-flood cooldown (mirrors the backend's 1-per-5s throttle on POST
  // /comments) — shared between the top-level composer and replies, since
  // it's the same rate-limited endpoint. Client-only, self-paced; lost on
  // reload is an accepted edge case.
  const cooldown = new Cooldown();
  $effect(() => () => cooldown.stop());

  function expand(node: Element) {
    const style = getComputedStyle(node);
    const height = parseFloat(style.height);
    const paddingTop = parseFloat(style.paddingTop);
    const paddingBottom = parseFloat(style.paddingBottom);
    const marginTop = parseFloat(style.marginTop);
    const borderTop = parseFloat(style.borderTopWidth);
    const borderBottom = parseFloat(style.borderBottomWidth);

    return {
      duration: reduced ? 0 : 180,
      css: (t: number) =>
        `overflow: hidden; height: ${t * height}px; margin-top: ${t * marginTop}px; padding-top: ${t * paddingTop}px; padding-bottom: ${t * paddingBottom}px; border-top-width: ${t * borderTop}px; border-bottom-width: ${t * borderBottom}px;`,
    };
  }

  function submitTop(draft: CommentDraft): Promise<boolean> {
    return runOrToast(() => publish(draft));
  }

  function submitReply(parentId: string, draft: CommentDraft) {
    return runOrToast(async () => {
      await publish(draft, parentId);
      replyToId = null;
    });
  }

  async function publish(draft: CommentDraft, parentId?: string) {
    await createMut.mutateAsync({
      targetType,
      targetId,
      parentId,
      text: draft.text,
      spoilerTag: draft.spoilerTag || undefined,
      mentions: draft.mentions,
    });
    cooldown.start(5);
    shouldPinToLatest = true;
    void tick().then(scrollToBottom);
  }

  function startEdit(c: CommentDto) {
    replyToId = null;
    editingId = c.id;
  }

  // ↑ in an empty field, as in Messages: the viewer's latest comment.
  function editLastMine() {
    const mine = [...comments, ...comments.flatMap(repliesOf)]
      .filter((c) => c.author?.id === auth.user?.id && !c.deleted && c.text)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .at(-1);
    if (mine) startEdit(mine);
  }

  function cancelEdit() {
    editingId = null;
  }

  function startReply(id: string) {
    editingId = null;
    replyToId = replyToId === id ? null : id;
  }

  function cancelReply() {
    replyToId = null;
  }

  function submitEdit(id: string, draft: CommentDraft): Promise<boolean> {
    return runOrToast(async () => {
      await updateMut.mutateAsync({
        id,
        text: draft.text,
        spoilerTag: draft.spoilerTag,
        mentions: draft.mentions,
      });
      editingId = null;
    });
  }

  function remove(id: string) {
    deferUndoable({
      message: m.comment_deleted(),
      hide: () => removedCommentIds.add(id),
      restore: () => removedCommentIds.delete(id),
      commit: () => deleteMut.mutate(id),
    });
  }

  async function copyText(comment: CommentDto) {
    try {
      await navigator.clipboard.writeText(comment.text ?? "");
      toast.success(m.chat_text_copied());
    } catch {
      toast.error(m.chat_copy_failed());
    }
  }

  /** Picking the reaction already given takes it back. */
  function toggleReaction(c: CommentDto, emote: Emote) {
    void runOrToast(() =>
      c.myReaction === emote
        ? unreactMut.mutateAsync(c.id)
        : reactMut.mutateAsync({ id: c.id, emote }),
    );
  }

  async function submitReport(report: {
    category: ReportCategory;
    motif?: ReportMotif;
    reason?: string;
  }) {
    if (!reportingId) return;
    try {
      await reportComment(
        reportingId,
        report.category,
        report.motif,
        report.reason,
      );
      toast.success(m.comment_reported());
    } catch {
      toast.error(m.comment_report_failed());
    } finally {
      reportingId = null;
    }
  }

  /** What its menu offers for a comment, to this viewer. */
  function actionsOf(c: CommentDto, isReply: boolean): CommentActions {
    const mine = c.author?.id === auth.user?.id;
    return {
      reply: !isReply && canParticipate ? () => startReply(c.id) : undefined,
      edit: mine ? () => startEdit(c) : undefined,
      copy:
        c.text && (mine || !hiddenAsSpoiler(c))
          ? () => void copyText(c)
          : undefined,
      markUnread: !mine && onmarkunread ? () => markUnread(c) : undefined,
      share: share && c.text ? () => (sharing = c) : undefined,
      ...(mine
        ? { remove: () => remove(c.id) }
        : { report: () => (reportingId = c.id) }),
    };
  }

  const hiddenAsSpoiler = (c: CommentDto): boolean =>
    c.masked &&
    c.author?.id !== auth.user?.id &&
    !showSpoilers &&
    !revealed.has(c.id);
</script>

{#snippet commentCard(c: CommentDto, isReply: boolean)}
  <CommentCard
    comment={c}
    {isReply}
    highlighted={highlightedId === c.id}
    masked={hiddenAsSpoiler(c)}
    {seriesHref}
    onreveal={() => (revealed = new Set(revealed).add(c.id))}
    onlongpress={() => (focusedId = c.id)}
    editor={editingId === c.id ? editor : undefined}>
    {#snippet footer()}
      {#if editingId !== c.id && replyToId !== c.id}
        <CommentActionRow
          comment={c}
          {canParticipate}
          actions={actionsOf(c, isReply)}
          onreact={(emote) => toggleReaction(c, emote)} />
      {/if}

      {#if replyToId === c.id}
        <div transition:expand class="mt-2">
          <CommentComposer
            id="comment-reply-{c.id}"
            {targetType}
            {targetId}
            label={m.comment_reply_label()}
            placeholder={!c.author
              ? m.comment_reply_placeholder()
              : c.author.anonymized
                ? m.comment_reply_to({ name: c.author.displayName })
                : m.comment_reply_to({ name: `@${c.author.username}` })}
            submitLabel={m.common_reply()}
            {allowSpoilerTag}
            waitSeconds={cooldown.remaining}
            busy={createMut.isPending}
            autofocus
            oncancel={cancelReply}
            onsubmit={(draft) => submitReply(c.id, draft)} />
        </div>
      {/if}
    {/snippet}
  </CommentCard>
{/snippet}

{#snippet editor(c: CommentDto)}
  <div transition:expand class="mt-2">
    <CommentComposer
      id="comment-edit-{c.id}"
      {targetType}
      {targetId}
      label={m.common_edit()}
      submitLabel={m.common_save()}
      initial={{
        text: c.text ?? "",
        spoilerTag: c.spoilerTag,
        mentions: c.mentions,
      }}
      {allowSpoilerTag}
      busy={updateMut.isPending}
      autofocus
      oncancel={cancelEdit}
      onsubmit={(draft) => submitEdit(c.id, draft)} />
  </div>
{/snippet}

<section class="relative flex min-h-0 flex-1 flex-col">
  <div class="relative min-h-0 flex-1">
    <div
      bind:this={feed}
      onscroll={updateJumpToLatest}
      class="h-full overflow-y-auto px-5 sm:px-6">
      <div bind:this={feedContent} class="py-4">
        {#if query.isPending}
          <p class="text-dim text-sm">{m.common_loading()}</p>
        {:else if query.isError}
          <div class="text-dim flex items-center justify-between gap-3 text-sm">
            <span>{m.comments_load_failed()}</span>
            <button
              class="btn btn-ghost btn-sm"
              onclick={() => query.refetch()}>
              {m.common_retry()}
            </button>
          </div>
        {:else if visibleComments.length === 0}
          <EmptyState compact art="chat">{m.comments_empty()}</EmptyState>
        {:else}
          {#if query.hasNextPage}
            <div
              use:inView={{
                onEnter: () => void loadOlder(),
                root: feed,
                rootMargin: "160px 0px 0px",
              }}
              class="mb-2 text-center">
              <button
                class="timecode text-dim hover:text-fg text-xs"
                disabled={query.isFetchingNextPage}
                onclick={loadOlder}>
                <BusyLabel
                  busy={query.isFetchingNextPage}
                  busyLabel={m.common_loading()}>
                  {m.common_load_more()}
                </BusyLabel>
              </button>
            </div>
          {/if}

          <div class="flex flex-col">
            {#each visibleComments as c (c.id)}
              {@const shownReplies = repliesOf(c)}
              {@const hiddenReplyCount = Math.max(
                0,
                c.replyCount - shownReplies.length,
              )}
              {#if c.id === unreadFrom}
                <div
                  role="separator"
                  data-unread-line
                  aria-label={m.chat_unread_from_here()}
                  class="text-accent my-1 flex items-center gap-2">
                  <span class="bg-accent h-px flex-1"></span>
                  <span
                    class={v2
                      ? "text-sm font-semibold"
                      : "text-micro font-mono font-bold tracking-widest uppercase"}>
                    {v2 ? m.chat_unread_from_here() : m.common_new()}
                  </span>
                  <span class="bg-accent h-px flex-1"></span>
                </div>
              {/if}
              {@render commentCard(c, false)}
              {#if shownReplies.length > 0}
                <div
                  class="border-border/70 v2:ml-4.5 v2:border-l-2 v2:pl-5.5 v2:border-surface-2 mt-1 ml-7 border-l pl-4">
                  {#each shownReplies as r (r.id)}
                    {#if !r.deleted}
                      {@render commentCard(r, true)}
                    {/if}
                  {/each}
                </div>
              {/if}
              {#if hiddenReplyCount > 0}
                <button
                  type="button"
                  class="ml-5 block text-left hover:underline disabled:opacity-50 {v2
                    ? 'text-dim py-1 text-sm font-semibold'
                    : 'timecode text-xs'}"
                  disabled={loadingReplies.has(c.id)}
                  onclick={() => expandReplies(c.id)}>
                  {hiddenReplyCount === 1
                    ? m.comments_more_replies_one({ count: hiddenReplyCount })
                    : m.comments_more_replies_many({ count: hiddenReplyCount })}
                </button>
              {/if}
            {/each}
          </div>
        {/if}
      </div>
    </div>

    {#if showJumpToLatest}
      <button
        type="button"
        transition:fly={{ y: 8, duration: 160 }}
        class="border-border bg-surface text-dim hover:text-fg hover:border-accent/60 absolute right-5 bottom-4 z-10 grid h-8 w-8 place-items-center rounded-full border shadow-lg transition-all hover:-translate-y-0.5 hover:scale-105 active:scale-95 sm:right-6"
        title={m.comments_jump_to_latest()}
        aria-label={m.comments_jump_to_latest()}
        onclick={scrollToBottom}>
        <Icon name="chevron-down" class="h-3.5 w-3.5" />
      </button>
    {/if}
  </div>

  <div
    class="shrink-0 {v2
      ? 'px-4 pt-2 pb-4'
      : 'border-border bg-bg border-t px-5 py-4 sm:px-6'}">
    {#if canParticipate}
      <CommentComposer
        id="comment-add-text"
        {targetType}
        {targetId}
        label={m.comment_add_label()}
        placeholder={m.comment_add_placeholder()}
        submitLabel={m.common_publish()}
        {allowSpoilerTag}
        waitSeconds={cooldown.remaining}
        busy={createMut.isPending}
        framed
        oneditlast={editLastMine}
        onsubmit={submitTop} />
    {:else}
      <p class="text-dim text-sm">
        {m.comments_track_to_participate()}
      </p>
    {/if}
  </div>
</section>

{#if focused}
  {@const { comment, isReply } = focused}
  {@const close = () => (focusedId = null)}
  <!-- Above the Messages sheet (z-50). -->
  <Drawer onclose={close} zIndex={60}>
    <div class="flex flex-col gap-2 px-3 pt-1 pb-3">
      {#if canParticipate}
        <div class="self-center">
          <CommentEmotePicker
            current={comment.myReaction}
            onpick={(emote) => {
              toggleReaction(comment, emote);
              close();
            }} />
        </div>
      {/if}
      <div class="flex flex-col" data-menu-sheet role="menu">
        <CommentMenuItems actions={actionsOf(comment, isReply)} {close} />
      </div>
    </div>
  </Drawer>
{/if}

{#if sharing && share}
  <CommentShareModal
    comment={sharing}
    {targetType}
    {targetId}
    title={share.title}
    href={share.href}
    onclose={() => (sharing = null)} />
{/if}

{#if reportingId}
  <ReportModal
    title={m.comment_report_title()}
    targetType="COMMENT"
    subject={reportingSubject}
    onClose={() => (reportingId = null)}
    onSubmit={submitReport} />
{/if}
