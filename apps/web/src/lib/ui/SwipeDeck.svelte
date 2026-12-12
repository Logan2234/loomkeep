<script lang="ts" module>
  import type { IconName } from "#lib/types/icon-name.js";
  import type { SwipeDirection } from "./swipe-deck";

  /** One of a deck's (at most three) answers, each thrown its own way. */
  export interface SwipeAction {
    id: string;
    direction: SwipeDirection;
    /** The button's name, for screen readers and its tooltip. */
    label: string;
    /** Printed on the card while it is dragged that way. */
    stamp: string;
    icon: IconName;
    tone: "dim" | "accent" | "success";
    /** Holding the button gives a stronger answer (a favourite, say). */
    holdLabel?: string;
  }

  /** Buttons left to right as the throws go: not seen, to watch, seen. */
  const ORDER: Record<SwipeDirection, number> = { left: 0, up: 1, right: 2 };
</script>

<script lang="ts" generics="T">
  import { tapFeedback } from "#lib/native/haptics.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import type { Snippet } from "svelte";
  import {
    heading,
    headingStrength,
    keyDirection,
    thrownTo,
  } from "./swipe-deck";

  let {
    items,
    key,
    actions,
    label,
    undoLabel,
    card,
    done,
    ondecide,
    onundo,
  }: {
    items: T[];
    key: (item: T) => string;
    actions: SwipeAction[];
    /** What the deck is, for screen readers. */
    label: string;
    undoLabel: string;
    card: Snippet<[T]>;
    /** Shown once every card is answered. */
    done: Snippet;
    /** Called at once: a throw never waits on the network. */
    ondecide: (item: T, action: string, held: boolean) => void;
    onundo: (item: T, action: string) => void;
  } = $props();

  const HOLD_MS = 450;
  const FLY_MS = 220;
  const BEHIND = 2;

  let root = $state<HTMLElement>();
  // Ready for the arrows at once, without the user clicking into it first.
  $effect(() => root?.focus({ preventScroll: true }));

  const FLY_PROPERTIES = "transform, opacity";

  let index = $state(0);
  let history = $state<{ item: T; action: string }[]>([]);
  let drag = $state({ x: 0, y: 0, active: false });
  let flying = $state<{ direction: SwipeDirection } | null>(null);
  let returning = $state<SwipeDirection | null>(null);
  let holding = $state<string | null>(null);

  // A new lot starts over.
  $effect.pre(() => {
    void items;
    index = 0;
    history = [];
  });

  const visible = $derived(items.slice(index, index + 1 + BEHIND));
  const byDirection = $derived(
    new Map(actions.map((action) => [action.direction, action])),
  );
  const toward = $derived(
    flying?.direction ?? (drag.active ? heading(drag.x, drag.y) : null),
  );
  const strength = $derived(
    flying ? 1 : drag.active ? headingStrength(drag.x, drag.y) : 0,
  );

  const OUT: Record<SwipeDirection, string> = {
    right: "translate(140%, -6%) rotate(22deg)",
    left: "translate(-140%, -6%) rotate(-22deg)",
    up: "translate(0, -130%) scale(0.96)",
  };

  function topTransform(): string {
    if (flying) return OUT[flying.direction];
    if (returning) return OUT[returning];
    if (drag.active) {
      return `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 18}deg)`;
    }
    return "none";
  }

  function decide(direction: SwipeDirection, held = false) {
    const action = byDirection.get(direction);
    const item = items[index];
    if (!action || item === undefined || flying) return;

    if (held) tapFeedback();
    history = [...history, { item, action: action.id }];
    ondecide(item, action.id, held);
    flying = { direction };
    drag = { x: 0, y: 0, active: false };
    setTimeout(
      () => {
        flying = null;
        index++;
      },
      prefersReducedMotion() ? 0 : FLY_MS,
    );
  }

  function undo() {
    const last = history.at(-1);
    if (!last || flying) return;
    const direction =
      actions.find((action) => action.id === last.action)?.direction ?? null;
    history = history.slice(0, -1);
    index--;
    onundo(last.item, last.action);
    if (prefersReducedMotion() || !direction) return;
    // The card comes back from where it was thrown.
    returning = direction;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => (returning = null)),
    );
  }

  let start = { x: 0, y: 0 };

  function onPointerDown(event: PointerEvent) {
    // The onboarding wizard swipes between its steps: a card is the deck's.
    event.stopPropagation();
    if (flying) return;
    start = { x: event.clientX, y: event.clientY };
    drag = { x: 0, y: 0, active: true };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (!drag.active) return;
    drag = {
      x: event.clientX - start.x,
      y: event.clientY - start.y,
      active: true,
    };
  }

  function onPointerUp(event: PointerEvent) {
    event.stopPropagation();
    if (!drag.active) return;
    const direction = thrownTo(drag.x, drag.y);
    if (direction && byDirection.has(direction)) decide(direction);
    else drag = { x: 0, y: 0, active: false };
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Backspace") {
      event.preventDefault();
      undo();
      return;
    }
    const direction = keyDirection(event.key);
    if (!direction || !byDirection.has(direction)) return;
    // Taken here: the wizard around it moves between steps on the arrows.
    event.preventDefault();
    event.stopPropagation();
    decide(direction, event.shiftKey);
  }

  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let held = false;

  function pressStart(action: SwipeAction) {
    held = false;
    if (!action.holdLabel) return;
    holding = action.id;
    holdTimer = setTimeout(() => {
      held = true;
      holding = null;
      decide(action.direction, true);
    }, HOLD_MS);
  }

  function pressEnd() {
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = null;
    holding = null;
  }

  function onButtonClick(action: SwipeAction) {
    // A hold already answered: its release is no second click.
    if (held) {
      held = false;
      return;
    }
    decide(action.direction);
  }

  const TONE: Record<SwipeAction["tone"], string> = {
    dim: "text-dim h-14 w-14",
    accent: "text-accent h-12 w-12",
    success: "text-success h-16 w-16",
  };
  const STAMP: Record<SwipeDirection, string> = {
    right: "top-6 left-5 -rotate-12 text-success",
    left: "top-6 right-5 rotate-12 text-fg",
    up: "bottom-28 left-1/2 -translate-x-1/2 text-accent",
  };
</script>

<!-- The arrows answer while focus is anywhere in the deck, its buttons
     included: the group takes them, as a toolbar would. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={root}
  class="flex h-full min-h-0 flex-col outline-none"
  role="group"
  aria-label={label}
  tabindex="-1"
  onkeydown={onKeydown}>
  <div class="relative min-h-0 flex-1">
    {#if index >= items.length && !flying}
      {@render done()}
    {:else}
      {#each [...visible].reverse() as item, i (key(item))}
        {@const depth = visible.length - 1 - i}
        {#if depth === 0}
          <div
            class="absolute inset-0 cursor-grab touch-none overflow-hidden rounded-3xl shadow-xl select-none active:cursor-grabbing motion-reduce:transition-none"
            class:transition-transform={!drag.active}
            class:duration-200={!drag.active}
            class:ease-out={!drag.active && !flying}
            class:ease-in={!!flying}
            style:transform={topTransform()}
            style:opacity={flying ? 0 : 1}
            style:transition-property={FLY_PROPERTIES}
            role="presentation"
            onpointerdown={onPointerDown}
            onpointermove={onPointerMove}
            onpointerup={onPointerUp}
            onpointercancel={() => (drag = { x: 0, y: 0, active: false })}>
            {@render card(item)}
            {#each actions as action (action.id)}
              <span
                aria-hidden="true"
                class="font-display pointer-events-none absolute rounded-lg border-[3px] border-current bg-black/25 px-3 py-1 text-2xl font-extrabold tracking-wide uppercase {STAMP[
                  action.direction
                ]}"
                style:opacity={toward === action.direction ? strength : 0}>
                {action.stamp}
              </span>
            {/each}
          </div>
        {:else}
          <div
            aria-hidden="true"
            class="absolute inset-0 overflow-hidden rounded-3xl shadow-lg transition-[transform,filter] duration-200 ease-out motion-reduce:transition-none"
            style:transform={`translateY(${depth * 12}px) scale(${1 - depth * 0.04})`}
            style:filter={`brightness(${1 - depth * 0.18})`}>
            {@render card(item)}
          </div>
        {/if}
      {/each}
    {/if}
  </div>

  <div class="flex items-center justify-center gap-5 pt-5 pb-2">
    {#each [...actions].sort((a, b) => ORDER[a.direction] - ORDER[b.direction]) as action (action.id)}
      <button
        type="button"
        class="bg-surface ring-border relative grid place-items-center rounded-full ring-1 transition-transform duration-150 ease-out hover:-translate-y-0.5 active:scale-95 disabled:opacity-40 motion-reduce:transition-none {TONE[
          action.tone
        ]}"
        aria-label={action.holdLabel
          ? `${action.label} · ${action.holdLabel}`
          : action.label}
        title={action.label}
        disabled={index >= items.length}
        onpointerdown={() => pressStart(action)}
        onpointerup={pressEnd}
        onpointerleave={pressEnd}
        onclick={() => onButtonClick(action)}>
        {#if holding === action.id}
          <span
            aria-hidden="true"
            class="hold-ring absolute inset-0 rounded-full border-2 border-current"
          ></span>
        {/if}
        <Icon name={action.icon} class="h-6 w-6" />
      </button>
    {/each}
  </div>

  <div class="flex justify-center pb-1">
    <button
      type="button"
      class="text-dim hover:text-fg text-sm underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-current disabled:opacity-40"
      disabled={history.length === 0}
      onclick={undo}>
      {undoLabel}
    </button>
  </div>
</div>

<style>
  .hold-ring {
    animation: hold 450ms linear forwards;
  }

  @keyframes hold {
    from {
      transform: scale(0.6);
      opacity: 0.2;
    }
    to {
      transform: scale(1.12);
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .hold-ring {
      animation: none;
    }
  }
</style>
