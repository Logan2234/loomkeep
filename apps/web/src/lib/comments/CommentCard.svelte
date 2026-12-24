<script lang="ts">
  import { longpress } from "#lib/actions/longpress.js";
  import type { CommentDto } from "#lib/api/generated/contracts.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { withUserTokens } from "#lib/chat/chat-markdown.js";
  import ChatMessageText from "#lib/chat/ChatMessageText.svelte";
  import LevelBadge from "#lib/gamification/LevelBadge.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import RelativeTime from "#lib/ui/RelativeTime.svelte";
  import { profilePath } from "@loomkeep/shared/rules";
  import type { Snippet } from "svelte";
  import CommentWorkCards from "./CommentWorkCards.svelte";

  // One comment of a thread, or one reply: its author and its text. What can
  // be done with it is the thread's, given as snippets.
  let {
    comment,
    isReply,
    highlighted,
    masked,
    seriesHref,
    onreveal,
    onlongpress,
    editor,
    footer,
  }: {
    comment: CommentDto;
    isReply: boolean;
    highlighted: boolean;
    /** A spoiler this viewer hasn't asked to read. */
    masked: boolean;
    seriesHref: string | null;
    onreveal: () => void;
    onlongpress: () => void;
    /** In place of the text while it's being edited. */
    editor?: Snippet<[CommentDto]>;
    footer: Snippet;
  } = $props();

  const v2 = isUiV2();
  const size = $derived(v2 ? (isReply ? 32 : 40) : isReply ? 28 : 32);
  const mentioned = $derived(
    comment.mentions.some((mention) => mention.id === auth.user?.id),
  );
</script>

<div
  id="comment-{comment.id}"
  class="group relative overflow-visible rounded-lg transition-colors duration-500
    {isReply ? 'py-2.5 pl-1' : '-mx-2 px-2 py-3.5'}
    {highlighted ? 'bg-accent/10' : ''}"
  use:longpress={{ onLongPress: onlongpress }}>
  {#if comment.deleted}
    <p class="text-dim text-sm italic">
      {comment.deletedByAdmin
        ? m.comment_deleted_by_admin()
        : m.comment_deleted()}
    </p>
  {:else}
    <div class="flex items-start gap-3">
      {#if !comment.author}
        <span class="shrink-0">
          <Avatar seed="utilisateur-supprime" {size} />
        </span>
      {:else if comment.author.anonymized}
        <!-- Seeded on the derived pseudonym, never the real id — a stable
             seed would let the same identicon resurface across unrelated
             threads and quietly de-anonymize the author. -->
        <span class="shrink-0">
          <Avatar seed={comment.author.displayName} {size} />
        </span>
      {:else}
        <a href={profilePath(comment.author.username)} class="shrink-0">
          <Avatar
            seed={comment.author.username}
            url={comment.author.avatarUrl}
            {size} />
        </a>
      {/if}
      <div class="min-w-0 flex-1">
        <div class="flex items-baseline gap-2">
          {#if mentioned}
            <span
              class="bg-accent inline-block h-1.5 w-1.5 shrink-0 rounded-full"
              aria-hidden="true"></span>
          {/if}
          {#if !comment.author}
            <span class="text-dim truncate text-sm font-semibold italic">
              {m.common_deleted_user()}
            </span>
          {:else if comment.author.anonymized}
            <span
              class={v2
                ? "truncate font-bold"
                : "timecode truncate text-sm font-semibold"}>
              {comment.author.displayName}
            </span>
          {:else}
            <a
              href={profilePath(comment.author.username)}
              class={v2
                ? "truncate font-bold underline-offset-4 hover:underline"
                : "btn-text text-sm"}>
              {comment.author.displayName}
            </a>
            {#if appConfig.gamificationEnabled}
              <LevelBadge xp={comment.author.xp} quiet={v2} />
            {/if}
          {/if}
          <RelativeTime
            iso={comment.createdAt}
            class={v2 ? "text-dim text-sm" : "timecode text-micro"} />
          {#if comment.edited}
            <span class="text-dim text-xs">{m.comment_edited_marker()}</span>
          {/if}
        </div>

        {#if editor}
          {@render editor(comment)}
        {:else if masked}
          <!-- The same hatched wall as a spoiler message in Messages. -->
          <button
            type="button"
            class="text-fg v2:bg-surface-2 mt-1.5 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-[filter] duration-150 hover:brightness-110 {v2
              ? ''
              : 'bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--accent)_22%,transparent)_0_8px,var(--surface-2)_8px_16px)]'}"
            onclick={onreveal}>
            <Icon name="eye-off" class="h-4 w-4" />
            {m.comment_reveal_spoiler()}
          </button>
        {:else}
          <div class="mt-1 text-[0.95rem] leading-6">
            <ChatMessageText
              text={withUserTokens(comment.text ?? "", comment.mentions)}
              fallbackSeries={seriesHref} />
          </div>
          {#if appConfig.chatEnabled}
            <CommentWorkCards text={comment.text ?? ""} />
          {/if}
        {/if}

        {@render footer()}
      </div>
    </div>
  {/if}
</div>
