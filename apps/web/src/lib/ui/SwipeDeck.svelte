<script lang="ts" module>
  import { isCoarsePointer } from "#lib/ui/pointer.js";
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
    /** Printed on the card, with `holdIcon`, while held or once held. */
    holdStamp?: string;
    holdIcon?: IconName;
  }

  /** Buttons left to right as the throws go: not seen, to watch, seen. */
  const ORDER: Record<SwipeDirection, number> = { left: 0, up: 1, right: 2 };
</script>

<script lang="ts" generics="T">
  import { successFeedback, tapFeedback } from "#lib/native/haptics.js";
  import { playStamp } from "#lib/ui/deck-sound.js";
  import { burst } from "#lib/ui/swipe-particles.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { untrack, type Snippet } from "svelte";
  import {
    heading,
    headingStrength,
    isTap,
    keyDirection,
    leanTilt,
    thrownTo,
  } from "./swipe-deck";

  let {
    items,
    key,
    actions,
    label,
    undoLabel,
    card,
    caption,
    back,
    done,
    foil = false,
    beside = false,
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
    /** Under the cards, about the top one. */
    caption?: Snippet<[T]>;
    /** The card's other side, turned over by a tap, Space or Enter. */
    back?: Snippet<[T]>;
    /** Shown once every card is answered. */
    done: Snippet;
    /** A rainbow in the top card's sheen under the mouse, for a rare card. */
    foil?: boolean;
    /** The buttons beside the card, where the screen is short: no caption. */
    beside?: boolean;
    /** Called at once: a throw never waits on the network. */
    /** `from` is where the card stood, for an effect to start from it. */
    ondecide: (
      item: T,
      action: string,
      held: boolean,
      from: DOMRect | null,
    ) => void;
    onundo: (item: T, action: string) => void;
  } = $props();

  const HOLD_MS = 450;
  const FLY_MS = 220;
  /** The stamp lands, and the card takes the blow, before it flies. */
  const SLAM_MS = 170;
  const BEHIND = 2;

  let root = $state<HTMLElement>();
  // Ready for the arrows at once, without the user clicking into it first.
  $effect(() => root?.focus({ preventScroll: true }));

  const MOVE_PROPERTIES = "transform, opacity, filter";
  const TURNED = "rotateY(180deg)";

  let index = $state(0);
  let history = $state<{ item: T; action: string }[]>([]);
  let drag = $state({ x: 0, y: 0, active: false });
  let flying = $state<{ direction: SwipeDirection; held: boolean } | null>(
    null,
  );
  let flipped = $state(false);
  // Kept once turned, so turning back shows it until the card faces front.
  let turned = $state(false);
  let slamming = $state<{ direction: SwipeDirection; held: boolean } | null>(
    null,
  );
  // Where the mouse is over the top card, from 0 to 1 each way: it tilts
  // toward it, a sheen following.
  let tilt = $state<{ x: number; y: number } | null>(null);

  // On a phone a foil card follows the device's lean instead. iOS sends no
  // orientation until the user allows it: no prompt for a sheen, it stays
  // flat there.
  $effect(() => {
    if (!foil || prefersReducedMotion() || !isCoarsePointer()) return;
    let rest: { beta: number; gamma: number } | null = null;
    const lean = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      rest ??= { beta, gamma };
      if (!drag.active && !slamming && !flying)
        tilt = leanTilt(beta, gamma, rest);
    };
    window.addEventListener("deviceorientation", lean);
    return () => {
      window.removeEventListener("deviceorientation", lean);
      tilt = null;
    };
  });
  let returning = $state<SwipeDirection | null>(null);
  let holding = $state<string | null>(null);

  // A new lot starts over, dealt from below; the first one shows, by a
  // nudge of its top card, that cards move.
  let dealing = $state(false);
  let lots = $state(0);
  $effect.pre(() => {
    void items;
    index = 0;
    history = [];
    dealing = true;
    lots = untrack(() => lots) + 1;
    const settle = setTimeout(() => (dealing = false), 1000);
    return () => clearTimeout(settle);
  });

  $effect.pre(() => {
    void index;
    flipped = false;
    turned = false;
  });

  const finished = $derived(index >= items.length && !flying);

  const visible = $derived(items.slice(index, index + 1 + BEHIND));
  const byDirection = $derived(
    new Map(actions.map((action) => [action.direction, action])),
  );
  const toward = $derived(
    flying?.direction ??
      slamming?.direction ??
      (drag.active ? heading(drag.x, drag.y) : null),
  );
  const strength = $derived(
    flying || slamming ? 1 : drag.active ? headingStrength(drag.x, drag.y) : 0,
  );

  const OUT: Record<SwipeDirection, string> = {
    right: "translate(140%, -6%) rotate(22deg)",
    left: "translate(-140%, -6%) rotate(-22deg)",
    up: "translate(0, -130%) scale(0.96)",
  };

  function topTransform(): string {
    if (flying) return OUT[flying.direction];
    if (returning) return OUT[returning];
    if (drag.active || slamming) {
      return `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 18}deg)`;
    }
    return "none";
  }

  // Ends the throw in progress at once: a quick tapper's next answer is
  // never lost waiting for the last card to finish flying.
  let land: (() => void) | null = null;

  function decide(direction: SwipeDirection, held = false) {
    land?.();
    const action = byDirection.get(direction);
    const item = items[index];
    if (!action || item === undefined) return;

    if (held) successFeedback();
    else tapFeedback();
    playStamp();
    const topCard = () =>
      root?.querySelector("[data-top]")?.getBoundingClientRect() ?? null;
    history = [...history, { item, action: action.id }];
    ondecide(item, action.id, held, topCard());
    slamming = { direction, held };
    drag = { ...drag, active: false };
    tilt = null;
    const still = prefersReducedMotion();
    let flight: ReturnType<typeof setTimeout> | undefined;
    const slam = setTimeout(
      () => {
        const from = topCard();
        if (from) burst(direction, from, action.tone);
        slamming = null;
        flying = { direction, held };
        drag = { x: 0, y: 0, active: false };
        flight = setTimeout(finish, still ? 0 : FLY_MS);
      },
      still ? 0 : SLAM_MS,
    );
    function finish() {
      clearTimeout(slam);
      clearTimeout(flight);
      slamming = null;
      flying = null;
      drag = { x: 0, y: 0, active: false };
      index++;
      land = null;
    }
    land = finish;
  }

  function undo() {
    land?.();
    const last = history.at(-1);
    if (!last) return;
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
    if (!drag.active) {
      if (event.pointerType !== "mouse" || prefersReducedMotion()) return;
      const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
      tilt = {
        x: (event.clientX - box.left) / box.width,
        y: (event.clientY - box.top) / box.height,
      };
      return;
    }
    drag = {
      x: event.clientX - start.x,
      y: event.clientY - start.y,
      active: true,
    };
  }

  function onPointerUp(event: PointerEvent) {
    event.stopPropagation();
    if (!drag.active) return;
    if (back && isTap(drag.x, drag.y)) {
      drag = { x: 0, y: 0, active: false };
      flipped = !flipped;
      turned = true;
      return;
    }
    const direction = thrownTo(drag.x, drag.y);
    if (direction && byDirection.has(direction)) decide(direction);
    else drag = { x: 0, y: 0, active: false };
  }

  function onKeydown(event: KeyboardEvent) {
    const onDeck = event.target === event.currentTarget;
    if (back && onDeck && (event.key === " " || event.key === "Enter")) {
      event.preventDefault();
      flipped = !flipped;
      turned = true;
      return;
    }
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
    // Haloed in --deck-tint when the page sets one (a poster's colour).
    success:
      "text-success h-16 w-16 shadow-[0_0_24px_-4px_var(--deck-tint,transparent)]",
  };
  function stampShown(action: SwipeAction): "plain" | "held" | null {
    const heldNow =
      holding === action.id ||
      (flying?.held && flying.direction === action.direction) ||
      (slamming?.held && slamming.direction === action.direction);
    if (heldNow && action.holdStamp) return "held";
    return toward === action.direction ? "plain" : null;
  }

  // The back cards land first; the nudge waits for the top one to settle.
  function dealDelay(depth: number, nudge: boolean): string {
    const landing = (visible.length - 1 - depth) * 110;
    return nudge ? `${landing}ms, ${landing + 700}ms` : `${landing}ms`;
  }

  function tiltTransform({ x, y }: { x: number; y: number }): string {
    return `rotateY(${(x - 0.5) * 14}deg) rotateX(${(0.5 - y) * 14}deg)`;
  }

  function cardTransform(depth: number): string {
    if (depth === 0) return topTransform();
    return `translateY(${depth * 14}px) scale(${1 - depth * 0.05})`;
  }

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
  class="deck @container flex h-full min-h-0 {beside
    ? 'justify-center gap-5'
    : 'flex-col'}"
  role="group"
  aria-label={label}
  tabindex="-1"
  onkeydown={onKeydown}>
  <!-- On a tablet, no taller than the shape allows: the buttons stay under
       the card. -->
  <div
    class="relative min-h-0 {beside && !finished && !flipped
      ? 'shrink-0'
      : 'flex-1'} {finished || beside ? '' : 'max-lg:max-h-[150cqw]'}">
    {#if finished}
      {@render done()}
    {:else}
      <!-- A poster's shape, as tall as the room allows. On a phone, a card
           turned over takes the whole width: its back is there to be read. -->
      <div
        class="relative mx-auto aspect-[2/3] h-full max-w-full {flipped
          ? beside
            ? 'aspect-auto'
            : 'max-md:aspect-auto'
          : ''}">
        {#each [...visible].reverse() as item, i (key(item))}
          {@const depth = visible.length - 1 - i}
          {@const top = depth === 0}
          <div
            class="absolute inset-0 duration-200 select-none perspective-[1000px] motion-reduce:transition-none {top
              ? 'cursor-grab touch-none active:cursor-grabbing'
              : ''}"
            class:ease-out={!flying || !top}
            class:ease-in={top && !!flying}
            style:transform={cardTransform(depth)}
            style:opacity={top && flying ? 0 : 1}
            style:filter={top ? "none" : `brightness(${1 - depth * 0.2})`}
            style:transition-property={top && drag.active
              ? "none"
              : MOVE_PROPERTIES}
            style:z-index={visible.length - depth}
            aria-hidden={top ? undefined : "true"}
            role="presentation"
            data-top={top ? "" : undefined}
            onpointerleave={top ? () => (tilt = null) : undefined}
            onpointerdown={top ? onPointerDown : undefined}
            onpointermove={top ? onPointerMove : undefined}
            onpointerup={top ? onPointerUp : undefined}
            onpointercancel={top
              ? () => (drag = { x: 0, y: 0, active: false })
              : undefined}>
            <div
              class="h-full w-full transition-transform duration-150 ease-out"
              class:thud={top && !!slamming}
              style:transform={top && tilt ? tiltTransform(tilt) : undefined}
              class:deal={dealing}
              class:nudge={dealing && top && lots === 1}
              style:animation-delay={dealing
                ? dealDelay(depth, top && lots === 1)
                : undefined}
              style:--deal-tilt={`${(depth - 1) * 7}deg`}>
              <div
                class="relative h-full w-full transition-transform duration-500 ease-out transform-3d motion-reduce:transition-none"
                style:transform={top && flipped ? TURNED : "none"}>
                <!-- Isolated: a blend inside (the glare, a card's sheen)
                     would otherwise isolate the turning card above, which
                     flattens its 3D and shows this face mirrored. -->
                <div
                  class="absolute inset-0 isolate overflow-hidden rounded-3xl shadow-xl backface-hidden">
                  {@render card(item)}
                  {#if top && tilt}
                    <span
                      aria-hidden="true"
                      class="glare pointer-events-none absolute inset-0"
                      class:foil
                      style:--gx={`${tilt.x * 100}%`}
                      style:--gy={`${tilt.y * 100}%`}></span>
                  {/if}
                  {#if back && top}
                    <span
                      aria-hidden="true"
                      class="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm">
                      <Icon name="info" class="h-4 w-4" />
                    </span>
                  {/if}
                </div>
                {#if back && top && turned}
                  <div
                    class="bg-surface absolute inset-0 overflow-hidden rounded-3xl shadow-xl backface-hidden"
                    style:transform={TURNED}>
                    {@render back(item)}
                  </div>
                {/if}
              </div>
            </div>
            {#if top}
              {#each actions as action (action.id)}
                {@const shown = stampShown(action)}
                <span
                  aria-hidden="true"
                  class="font-display pointer-events-none absolute flex items-center gap-1.5 rounded-lg border-[3px] border-current bg-black/30 px-3 py-1 text-2xl font-extrabold tracking-wide uppercase {STAMP[
                    action.direction
                  ]}"
                  class:hold-stamp={holding === action.id}
                  class:slam={slamming?.direction === action.direction}
                  style:opacity={shown === "held" ? 1 : shown ? strength : 0}>
                  {#if shown === "held" && action.holdIcon}
                    <Icon name={action.holdIcon} class="h-6 w-6 fill-current" />
                  {/if}
                  {shown === "held" ? action.holdStamp : action.stamp}
                </span>
              {/each}
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>

  {#if !finished}
    {#if caption && !beside && items[index] !== undefined}
      {@render caption(items[index])}
    {/if}
    <div
      class="flex shrink-0 items-center justify-center {beside
        ? 'flex-col gap-1.5'
        : 'gap-5 pt-5 pb-1'}">
      {#each [...actions].sort((a, b) => ORDER[a.direction] - ORDER[b.direction]) as action, i (action.id)}
        <div class="relative">
          {#if i === 0}
            <button
              type="button"
              class="bg-surface ring-border text-dim hover:text-fg absolute {beside
                ? 'top-2.5 -right-12'
                : '-bottom-1 -left-12'} grid h-9 w-9 place-items-center rounded-full ring-1 transition-[color,opacity,translate] duration-150 ease-out hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-0 motion-reduce:transition-none"
              aria-label={undoLabel}
              title={history.length ? undoLabel : undefined}
              disabled={history.length === 0}
              onclick={undo}>
              <Icon name="reply" class="h-4 w-4" />
            </button>
          {/if}
          <button
            type="button"
            class="bg-surface ring-border relative grid place-items-center rounded-full ring-1 transition-[translate,scale,box-shadow] duration-300 ease-out hover:-translate-y-0.5 active:scale-95 motion-reduce:transition-none {TONE[
              action.tone
            ]}"
            aria-label={action.holdLabel
              ? `${action.label} · ${action.holdLabel}`
              : action.label}
            title={action.holdLabel
              ? `${action.label} · ${action.holdLabel}`
              : action.label}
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
            {#if action.holdIcon}
              <span
                aria-hidden="true"
                class="bg-surface ring-border text-accent absolute -top-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full ring-1">
                <Icon name={action.holdIcon} class="h-3 w-3 fill-current" />
              </span>
            {/if}
          </button>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  /* Focused on mount so the arrows answer at once, not by the keyboard: the
     global focus ring would frame the whole deck. Its buttons keep theirs. */
  .deck:focus-visible {
    outline: none;
  }

  .slam {
    animation: slam 170ms cubic-bezier(0.3, 1.5, 0.5, 1) forwards;
  }

  @keyframes slam {
    from {
      scale: 2.2;
      opacity: 0;
    }
    to {
      scale: 1;
      opacity: 1;
    }
  }

  .thud {
    animation: thud 170ms ease-out;
  }

  @keyframes thud {
    50% {
      scale: 0.97;
    }
  }

  /* A highlight under the mouse, and a faint rainbow on a foil card. */
  .glare {
    mix-blend-mode: overlay;
    opacity: 0.5;
    background: radial-gradient(
      circle at var(--gx) var(--gy),
      rgb(255 255 255 / 0.55),
      transparent 45%
    );
  }

  .glare.foil {
    background:
      radial-gradient(
        circle at var(--gx) var(--gy),
        rgb(255 255 255 / 0.55),
        transparent 45%
      ),
      conic-gradient(
        from 210deg at var(--gx) var(--gy),
        #ff7ac7,
        #7ad7ff,
        #9aff8a,
        #ffe27a,
        #ff7ac7
      );
  }

  .deal {
    animation: deal 520ms cubic-bezier(0.2, 0.9, 0.3, 1.15) backwards;
  }

  .deal.nudge {
    animation:
      deal 520ms cubic-bezier(0.2, 0.9, 0.3, 1.15) backwards,
      nudge 1100ms ease-in-out;
  }

  @keyframes deal {
    from {
      transform: translateY(115%) rotate(var(--deal-tilt));
      opacity: 0;
    }
  }

  @keyframes nudge {
    25% {
      transform: translateX(-22px) rotate(-4deg);
    }
    60% {
      transform: translateX(22px) rotate(4deg);
    }
  }
  .hold-ring {
    animation: hold 450ms linear forwards;
  }

  .hold-stamp {
    animation: hold-stamp 450ms ease-in forwards;
  }

  @keyframes hold-stamp {
    from {
      opacity: 0;
      scale: 0.8;
    }
    to {
      opacity: 1;
      scale: 1;
    }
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
    .hold-ring,
    .hold-stamp,
    .slam,
    .thud {
      animation: none;
    }
  }
</style>
