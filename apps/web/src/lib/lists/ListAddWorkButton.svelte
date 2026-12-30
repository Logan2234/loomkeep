<script lang="ts">
  import Drawer from "#lib/ui/Drawer.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import ListAddWork from "#lib/lists/ListAddWork.svelte";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { scale } from "svelte/transition";

  // "Ajouter" on a list: the search opens under the button on a desktop, as
  // a bottom sheet on a phone. Not a Dropdown — that one sizes itself once,
  // on opening, and the results only come afterwards.
  let {
    listId,
    title,
    inList,
    placement = "end",
    class: cls = "btn btn-primary",
  }: {
    listId: string;
    title: string;
    inList: Set<string>;
    /** The button's edge the search lines up with. */
    placement?: "start" | "end";
    class?: string;
  } = $props();

  const reduced = prefersReducedMotion();
  let open = $state(false);
  let trigger = $state<HTMLButtonElement | null>(null);

  function close() {
    open = false;
    trigger?.focus();
  }

  const SCREEN_MARGIN = 16;
  /** Slides the search back in where the button leaves it no room. */
  function keepOnScreen(node: HTMLElement) {
    if (placement !== "start" || !trigger) return;
    const right = trigger.getBoundingClientRect().left + node.offsetWidth;
    const room = document.documentElement.clientWidth - SCREEN_MARGIN;
    if (right > room) node.style.left = `${room - right}px`;
  }

  function onWindowKeydown(event: KeyboardEvent) {
    if (open && !layout.compact && event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div class="relative">
  <button
    bind:this={trigger}
    type="button"
    class={cls}
    aria-expanded={open}
    aria-haspopup="dialog"
    onclick={() => (open = !open)}>
    <Icon name="plus" class="h-4 w-4" />
    {m.common_add()}
  </button>

  {#if open && !layout.compact}
    <button
      type="button"
      tabindex="-1"
      class="fixed inset-0 z-30 cursor-default"
      aria-label={m.common_close()}
      onclick={close}></button>
    <div
      use:keepOnScreen
      role="dialog"
      aria-label={m.list_add_work_title({ title })}
      data-escape-consumer
      transition:scale={{ duration: reduced ? 0 : 120, start: 0.95 }}
      style:transform-origin={placement === "end" ? "top right" : "top left"}
      class="border-border bg-surface absolute top-full z-40 rounded-[18px] border-0 p-3 shadow-2xl {placement ===
      'end'
        ? 'right-0'
        : 'left-0'} mt-2 flex max-h-[min(32rem,70vh)] w-[26rem] max-w-[calc(100vw-2rem)] flex-col">
      <ListAddWork {listId} {inList} />
    </div>
  {/if}
</div>

{#if open && layout.compact}
  <Drawer onclose={() => (open = false)} labelledby="list-add-title">
    <div class="flex max-h-[80vh] min-h-0 flex-col px-5 pb-3">
      <h2 id="list-add-title" class="font-display px-0 pb-3 text-xl font-bold">
        {m.list_add_work_title({ title })}
      </h2>
      <ListAddWork {listId} {inList} />
    </div>
  </Drawer>
{/if}
