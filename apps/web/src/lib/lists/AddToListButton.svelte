<script lang="ts">
  import type { ListItemTargetType } from "@loomkeep/shared/contracts";
  import { m } from "#lib/paraglide/messages.js";
  import AddToListModal from "./AddToListModal.svelte";
  import Icon from "../ui/Icon.svelte";

  // Per-work "add to a list" entry point for the 4 detail pages — opens a
  // checklist of the viewer's own lists (AddToListModal). Managing your own
  // lists always works, even with social off (mirrors reviews/comments'
  // own-content-ungated split), so this button is never social-gated.
  let {
    targetType,
    targetId,
    href,
    look,
  }: {
    targetType: ListItemTargetType;
    /** Null for a work the instance doesn't hold yet: `href` names it then. */
    targetId: string | null;
    /** The work's page, to list it without tracking it. */
    href?: string;
    /** In words, or a bare icon among others. */
    look?: "button" | "icon";
  } = $props();

  let open = $state(false);
  // Its first list gives the work an id, before the page hears of it.
  let listed = $state<{ href: string; id: string } | null>(null);
  const knownId = $derived(
    targetId ?? (listed && listed.href === href ? listed.id : null),
  );
</script>

{#if look}
  <button
    type="button"
    class={look === "icon"
      ? "stage-icon"
      : "btn btn-ghost mr-1 h-12 gap-2 px-5 whitespace-nowrap max-lg:px-3.5"}
    aria-label={look === "icon" ? m.add_to_list_button() : undefined}
    title={look === "icon" ? m.add_to_list_button() : undefined}
    onclick={() => (open = true)}>
    <Icon name="list" class="h-5 w-5" />
    {#if look === "button"}{m.add_to_list_button()}{/if}
  </button>
{:else}
  <button
    class="btn btn-ghost h-9 w-9 rounded-md p-0 max-sm:min-h-0 sm:h-auto sm:w-auto sm:rounded-lg sm:px-4 sm:py-2"
    title={m.add_to_list_button()}
    onclick={() => (open = true)}>
    <Icon name="list" class="h-4 w-4" />
    <span class="hidden sm:inline">{m.add_to_list_button()}</span>
  </button>
{/if}

{#if open}
  <AddToListModal
    {targetType}
    targetId={knownId}
    {href}
    onListed={(id) => href && (listed = { href, id })}
    onClose={() => (open = false)} />
{/if}
