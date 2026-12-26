<script lang="ts">
  // The settings of a widget, beside it: the page stays in view and the widget
  // changes as they do. Placed in the editor's grid, so it follows both.
  import type {
    HomeWidgetBody,
    HomeWidgetConfigBody,
  } from "#lib/api/generated/contracts.js";
  import { escapeReaches } from "#lib/chat/conversation-presentation.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { onMount } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { scale } from "svelte/transition";
  import { besideWidget, PANEL_WIDTH, type WidgetBox } from "./panel-place";
  import WidgetSettings from "./WidgetSettings.svelte";

  let {
    widget,
    box,
    room,
    onchange,
    onclose,
  }: {
    widget: HomeWidgetBody;
    /** Where the widget is in the grid, in pixels. */
    box: WidgetBox;
    /** The grid's width. */
    room: number;
    onchange: (config: HomeWidgetConfigBody) => void;
    onclose: () => void;
  } = $props();

  const reduced = prefersReducedMotion();
  const def = $derived(HOME_WIDGETS[widget.type]);
  const place = $derived(besideWidget(box, room));
  let panel = $state<HTMLElement>();

  onMount(() => {
    const opener = document.activeElement;
    panel?.focus({ preventScroll: true });
    // Whole on opening, and each time it grows: clear of the editor's bar.
    let height = 0;
    const observer = new ResizeObserver(() => {
      const grown = panel ? panel.offsetHeight > height : false;
      height = panel?.offsetHeight ?? 0;
      if (grown)
        panel?.scrollIntoView({
          block: "nearest",
          behavior: reduced ? "auto" : "smooth",
        });
    });
    observer.observe(panel!);
    return () => {
      observer.disconnect();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  });

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    // A menu of the panel, or a dialog over the page, closes first.
    if (!escapeReaches(panel)) return;
    event.preventDefault();
    onclose();
  }

  // Elsewhere on the grid closes it. The editor's bar doesn't: its "Undo"
  // takes back what is chosen here.
  function onpointerdown(event: PointerEvent) {
    const target = event.target as Element;
    const grid = panel?.parentElement;
    if (!grid?.contains(target) || panel?.contains(target)) return;
    if (target.closest(`#widget-${CSS.escape(widget.id)}`)) return;
    onclose();
  }
</script>

<svelte:window {onkeydown} {onpointerdown} />

<div
  bind:this={panel}
  role="dialog"
  aria-label={m.home_editor_configure({ name: def.title() })}
  tabindex="-1"
  class="border-border bg-surface absolute top-0 left-0 z-35 flex max-h-[min(36rem,calc(100dvh-11rem))] scroll-mt-20 scroll-mb-28 flex-col overflow-hidden rounded-[20px] border shadow-2xl outline-none select-text"
  style:width={`${Math.min(PANEL_WIDTH, room)}px`}
  style:translate={`${place.left}px ${place.top}px`}
  style:transform-origin={place.origin}
  transition:scale={{
    start: 0.95,
    duration: reduced ? 0 : 180,
    easing: cubicOut,
  }}>
  <header class="flex shrink-0 items-center gap-3 pt-4 pr-3 pb-2.5 pl-4.5">
    <Icon name={def.icon} class="text-accent h-5 w-5 shrink-0" />
    <h3
      class="font-display min-w-0 flex-1 text-lg leading-tight font-extrabold">
      {def.title()}
    </h3>
    <button
      type="button"
      class="btn-icon h-9 w-9"
      aria-label={m.common_close()}
      onclick={onclose}>
      <Icon name="x" class="h-5 w-5" />
    </button>
  </header>
  <div class="min-h-0 overflow-y-auto px-3.5 pt-1 pb-4">
    <WidgetSettings {widget} {onchange} />
  </div>
</div>
