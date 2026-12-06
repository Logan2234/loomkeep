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
  import { COMMENT_EMOTE_DISPLAY } from "#lib/constants/comment-emotes.js";
  import { m } from "#lib/paraglide/messages.js";
  import NewBadge from "#lib/premium/NewBadge.svelte";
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

  const count = $derived(countQuery.data?.count ?? 0);
  const comments = $derived(
    (commentsQuery.data?.items ?? []).filter((c) => !c.deleted).slice(0, SHOWN),
  );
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
    {#if countQuery.data && commentsQuery.data}
      <section class="mt-6" in:fade={{ duration: reduced ? 0 : 200 }}>
        <h2 class="font-display mb-3 flex items-center gap-2 text-xl font-bold">
          {m.comments_discussion()}
          {#if count > 0}
            <span class="timecode text-dim text-sm tabular-nums">{count}</span>
          {/if}
          {#if isFeatureNew("discussion-preview")}
            <NewBadge />
          {/if}
        </h2>

        <div class="card overflow-hidden">
          {#if count === 0}
            <div class="px-4 py-5 text-center">
              <p class="font-semibold">{m.comments_preview_empty()}</p>
              <p class="text-dim mt-1 text-sm">
                {canParticipate
                  ? m.comments_preview_empty_hint()
                  : m.comments_track_to_participate()}
              </p>
            </div>
          {/if}

          {#each comments as comment (comment.id)}
            <div class="border-border relative border-b">
              <!-- Under the content, so the whole row opens the discussion
                   and the reveal button keeps its own tap. -->
              <button
                type="button"
                class="hover:bg-surface-2 active:bg-surface-2 absolute inset-0 w-full transition-colors duration-150"
                aria-label={m.comments_preview_open({ name: name(comment) })}
                onclick={() => openDiscussion(comment.id)}></button>
              <div
                class="pointer-events-none relative flex gap-2.5 px-3.5 py-3">
                <Avatar
                  seed={comment.author?.username ?? "?"}
                  url={comment.author?.avatarUrl}
                  size={36}
                  class="shrink-0" />
                <div class="min-w-0 flex-1">
                  <p class="flex items-baseline justify-between gap-2">
                    <span class="truncate text-sm font-bold">
                      {name(comment)}
                    </span>
                    <span class="timecode text-dim text-micro shrink-0">
                      {formatRelative(comment.createdAt)}
                    </span>
                  </p>
                  {#if hidden(comment)}
                    <button
                      type="button"
                      class="pointer-events-auto relative mt-0.5 block w-full overflow-hidden rounded-md text-left"
                      onclick={() => (revealed = [...revealed, comment.id])}>
                      <span
                        class="line-clamp-2 text-sm blur-[6px] select-none"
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
                    <p
                      class="line-clamp-2 text-sm [overflow-wrap:anywhere]"
                      in:fade={{ duration: reduced ? 0 : 150 }}>
                      {chatPreview(comment.text ?? "")}
                    </p>
                  {/if}
                  {#if comment.reactions.length > 0 || comment.replyCount > 0}
                    <p class="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {#each comment.reactions as reaction (reaction.emote)}
                        <span
                          class="bg-surface-2 text-dim rounded-full px-2 py-0.5 text-xs">
                          {COMMENT_EMOTE_DISPLAY[reaction.emote]}
                          {reaction.count}
                        </span>
                      {/each}
                      {#if comment.replyCount > 0}
                        <span class="timecode text-dim text-micro">
                          {m.comments_preview_replies({
                            count: comment.replyCount,
                          })}
                        </span>
                      {/if}
                    </p>
                  {/if}
                </div>
              </div>
            </div>
          {/each}

          <!-- With nothing written and no right to write, there's nowhere to go. -->
          {#if count > 0 || canParticipate}
            <div class="p-3">
              <button
                type="button"
                class="btn btn-primary w-full"
                aria-haspopup="dialog"
                onclick={() => openDiscussion()}>
                <Icon name="message" class="h-4 w-4" />
                {count === 0
                  ? m.comments_preview_start()
                  : canParticipate
                    ? m.comments_preview_join()
                    : m.comments_preview_read()}
              </button>
            </div>
          {/if}
        </div>
      </section>
    {/if}
  {/snippet}
</CommentsPanel>
