<script lang="ts" module>
  /** What a comment's menu can do; an absent action isn't offered. */
  export interface CommentActions {
    reply?: () => void;
    edit?: () => void;
    copy?: () => void;
    markUnread?: () => void;
    share?: () => void;
    remove?: () => void;
    report?: () => void;
  }
</script>

<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { ComponentProps } from "svelte";

  // The same entries in a comment's "…" menu and in its long-press sheet.
  let { actions, close }: { actions: CommentActions; close: () => void } =
    $props();
</script>

{#snippet item(
  icon: ComponentProps<typeof Icon>["name"],
  label: string,
  run: (() => void) | undefined,
  danger = false,
)}
  {#if run}
    <button
      role="menuitem"
      class="menu-item {danger
        ? 'menu-item-danger border-border not-first:border-t'
        : ''}"
      onclick={() => {
        // Before closing: in the sheet, that forgets the comment acted on.
        run();
        close();
      }}>
      <Icon name={icon} class="h-4 w-4" />
      {label}
    </button>
  {/if}
{/snippet}

{@render item("reply", m.common_reply(), actions.reply)}
{@render item("edit", m.common_edit(), actions.edit)}
{@render item("copy", m.chat_copy_text(), actions.copy)}
{@render item("mark-unread", m.chat_mark_unread(), actions.markUnread)}
{@render item("forward", m.chat_share_comment_ellipsis(), actions.share)}
{@render item("trash", m.common_delete(), actions.remove, true)}
{@render item("flag", m.common_report(), actions.report, true)}
