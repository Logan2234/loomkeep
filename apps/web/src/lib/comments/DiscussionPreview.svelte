<script lang="ts">
  // The last comments of a work's discussion, on its page. They show without
  // being asked for: until the work is finished, each one stays blurred until
  // tapped, whether or not its author tagged it as a spoiler.
  import { getCommentCount, getComments } from "#lib/api/comments.js";
  import type { CommentDto } from "#lib/api/generated/contracts.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { chatPreview } from "#lib/chat/chat-markdown.js";
  import { m } from "#lib/paraglide/messages.js";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatRelative } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { revealSpoilersOnOpen } from "#lib/work/spoiler-default.js";
  import type { WorkTargetType } from "@loomkeep/shared/enums";
  import { fade } from "svelte/transition";
  import CommentsPanel from "./CommentsPanel.svelte";

  const SHOWN = 3;

  let {
    targetType,
    targetId,
    title,
    canParticipate,
    finished,
  }: {
    targetType: WorkTargetType;
    targetId: string;
    title: string;
    canParticipate: boolean;
    /** The viewer is done with the work: nothing left to spoil. */
    finished: boolean;
  } = $props();

  const v2 = isUiV2();
  const reduced = prefersReducedMotion();

  const countQuery = createApiQuery(() => ({
    key: keys.comments.count(targetType, targetId),
    fetch: () => getCommentCount(targetType, targetId),
  }));
  const commentsQuery = createApiQuery(() => ({
    key: keys.comments.preview(targetType, targetId),
    // A few more than shown: deleted ones are left out.
    fetch: () => getComments(targetType, targetId, 1, SHOWN * 3),
  }));

  const loading = $derived(countQuery.loading || commentsQuery.loading);
  const count = $derived(countQuery.data?.count ?? 0);
  const comments = $derived(
    (commentsQuery.data?.items ?? []).filter((c) => !c.deleted).slice(0, SHOWN),
  );
  const authors = $derived([
    ...new Map(comments.map((c) => [c.author?.id, c.author])).values(),
  ]);
  const spoilersShown = $derived(revealSpoilersOnOpen(finished));
  let revealed = $state<string[]>([]);

  function hidden(comment: CommentDto): boolean {
    if (targetType === "MUSIC" || spoilersShown) return false;
    if (comment.author?.id === auth.user?.id) return false;
    if (revealed.includes(comment.id)) return false;
    return !finished || comment.masked;
  }

  const name = (comment: CommentDto) =>
    comment.author?.displayName ?? m.chat_deleted_account();
</script>

<CommentsPanel
  {targetType}
  {targetId}
  {title}
  {canParticipate}
  revealSpoilersByDefault={finished}>
  {#snippet trigger(openDiscussion)}
    {#if loading || (countQuery.data && commentsQuery.data)}
      <section class="v2:mt-0 mt-6">
        <h2 class="font-display mb-3 flex items-center gap-2 text-xl font-bold">
          {m.comments_discussion()}
          {#if count > 0}
            <span class="timecode text-dim text-sm tabular-nums">{count}</span>
          {/if}
          {#if !v2 && isFeatureNew("discussion-preview")}
            <NewBadge />
          {/if}
        </h2>

        <!-- Outlined, not filled: a lighter block on the page reads heavy. -->
        {#if loading}
          <div
            role="status"
            aria-busy="true"
            class="border-border flex items-center gap-2.5 rounded-xl border px-3.5 py-3">
            <span class="sr-only">{m.common_loading()}</span>
            <div class="skeleton h-[26px] w-[26px] shrink-0 rounded-full"></div>
            <div class="skeleton h-3.5 w-1/3 rounded"></div>
            <div class="skeleton ml-auto h-8 w-24 shrink-0 rounded-full"></div>
          </div>
        {:else if v2}
          <div in:fade={{ duration: reduced ? 0 : 200 }}>
            {#if comments.length > 0}
              <ul class="flex flex-col gap-4">
                {#each comments as comment (comment.id)}
                  <li class="flex gap-3">
                    <Avatar
                      seed={comment.author?.username ?? "?"}
                      url={comment.author?.avatarUrl}
                      size={40}
                      class="shrink-0" />
                    <div class="min-w-0 flex-1">
                      <p class="truncate">
                        <span class="font-semibold">{name(comment)}</span>
                        <span class="text-dim text-sm">
                          {formatRelative(comment.createdAt)}
                        </span>
                      </p>
                      {#if hidden(comment)}
                        <button
                          type="button"
                          class="relative block w-full overflow-hidden rounded-md text-left"
                          onclick={() =>
                            (revealed = [...revealed, comment.id])}>
                          <span
                            class="block truncate blur-[6px] select-none"
                            aria-hidden="true">
                            {chatPreview(comment.text ?? "")}
                          </span>
                          <span
                            class="absolute inset-0 flex items-center gap-1.5 text-sm font-semibold">
                            <Icon name="eye-off" class="h-4 w-4" />
                            {m.chat_spoiler_reveal()}
                          </span>
                        </button>
                      {:else}
                        <p
                          class="text-soft line-clamp-2 break-words"
                          in:fade={{ duration: reduced ? 0 : 150 }}>
                          {chatPreview(comment.text ?? "")}
                        </p>
                      {/if}
                    </div>
                  </li>
                {/each}
              </ul>
            {:else if count === 0}
              <p class="text-soft">{m.comments_none_yet()}</p>
              {#if !canParticipate}
                <p class="text-dim mt-1 text-sm">
                  {m.comments_track_to_participate()}
                </p>
              {/if}
            {/if}
            {#if count > 0}
              <button
                type="button"
                class="link-accent {comments.length > 0 ? 'mt-3 ml-13' : ''}"
                aria-haspopup="dialog"
                onclick={() => openDiscussion()}>
                {canParticipate
                  ? m.comments_join_discussion()
                  : m.comments_read_discussion()}
              </button>
            {:else if canParticipate}
              <button
                type="button"
                class="btn btn-ghost mt-3"
                aria-haspopup="dialog"
                onclick={() => openDiscussion()}>
                {m.comments_start_discussion()}
              </button>
            {/if}
          </div>
        {:else}
          <div
            class="border-border rounded-xl border px-3.5 py-3"
            in:fade={{ duration: reduced ? 0 : 200 }}>
            <div class="flex items-center gap-2.5">
              {#if count === 0}
                <span
                  class="border-dim text-dim grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full border border-dashed">
                  <Icon name="message" class="h-3.5 w-3.5" />
                </span>
                <div class="min-w-0 flex-1 text-sm">
                  <p class="text-dim">{m.comments_preview_empty()}</p>
                  {#if !canParticipate}
                    <p class="text-dim mt-0.5 text-xs">
                      {m.comments_track_to_participate()}
                    </p>
                  {/if}
                </div>
              {:else}
                <div class="flex flex-1">
                  {#each authors as author (author?.id ?? "deleted")}
                    <Avatar
                      seed={author?.username ?? "?"}
                      url={author?.avatarUrl}
                      size={26}
                      class="ring-bg -ml-2 shrink-0 ring-2 first:ml-0" />
                  {/each}
                </div>
              {/if}

              <!-- With nothing written and no right to write, there's nowhere to go. -->
              {#if count > 0 || canParticipate}
                <button
                  type="button"
                  class="btn btn-primary btn-sm shrink-0 rounded-full px-3.5 text-sm"
                  aria-haspopup="dialog"
                  onclick={() => openDiscussion()}>
                  <Icon name="message" class="h-4 w-4" />
                  {count === 0
                    ? m.comments_preview_start()
                    : canParticipate
                      ? m.comments_preview_join()
                      : m.comments_preview_read()}
                </button>
              {/if}
            </div>

            {#if comments.length > 0}
              <ul class="border-border mt-2.5 space-y-1.5 border-t pt-2">
                {#each comments as comment (comment.id)}
                  <li class="flex min-w-0 items-baseline gap-2 text-sm">
                    <span class="max-w-[35%] shrink-0 truncate font-bold">
                      {name(comment)}
                    </span>
                    {#if hidden(comment)}
                      <button
                        type="button"
                        class="relative min-w-0 flex-1 overflow-hidden rounded-md text-left"
                        onclick={() => (revealed = [...revealed, comment.id])}>
                        <span
                          class="block truncate blur-[6px] select-none"
                          aria-hidden="true">
                          {chatPreview(comment.text ?? "")}
                        </span>
                        <span
                          class="absolute inset-0 flex items-center gap-1.5 text-xs font-bold">
                          <Icon name="eye-off" class="h-3.5 w-3.5" />
                          {m.chat_spoiler_reveal()}
                        </span>
                      </button>
                    {:else}
                      <span
                        class="text-dim min-w-0 flex-1 truncate"
                        in:fade={{ duration: reduced ? 0 : 150 }}>
                        {chatPreview(comment.text ?? "")}
                      </span>
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
      </section>
    {/if}
  {/snippet}
</CommentsPanel>
