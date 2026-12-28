<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { dragged, drawFramed, insidePhoto, MAX_ZOOM } from "./crop";
  import type { Framing } from "./crop";

  // The square a photo is cut to: dragged under the frame, zoomed with the
  // slider, the wheel or two fingers.
  let {
    photo,
    framing = $bindable(),
  }: { photo: ImageBitmap; framing: Framing } = $props();

  // Twice the frame's size on screen, for the dense ones.
  const CANVAS_SIZE = 600;
  const KEY_STEP = 0.05;
  const ZOOM_STEP = 0.25;
  const WHEEL_SPEED = 0.002;
  const KEYS: Partial<Record<string, { x: number; y: number }>> = {
    ArrowLeft: { x: KEY_STEP, y: 0 },
    ArrowRight: { x: -KEY_STEP, y: 0 },
    ArrowUp: { x: 0, y: KEY_STEP },
    ArrowDown: { x: 0, y: -KEY_STEP },
  };

  let canvas = $state<HTMLCanvasElement>();
  $effect(() => {
    if (canvas) drawFramed(canvas, photo, framing);
  });

  const zoomTo = (zoom: number) =>
    (framing = insidePhoto(photo, { ...framing, zoom }));

  const step = (by: number) =>
    zoomTo(Math.min(MAX_ZOOM, Math.max(1, framing.zoom + by)));

  const fingers = new Map<number, { x: number; y: number }>();
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  function press(e: PointerEvent) {
    canvas?.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function move(e: PointerEvent) {
    const last = fingers.get(e.pointerId);
    if (!last || !canvas) return;
    const before = fingers.size === 2 ? spread() : 0;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (fingers.size === 2 && before > 0) {
      zoomTo((framing.zoom * spread()) / before);
      return;
    }

    framing = dragged(photo, framing, {
      x: (e.clientX - last.x) / canvas.clientWidth,
      y: (e.clientY - last.y) / canvas.clientHeight,
    });
  }

  const release = (e: PointerEvent) => fingers.delete(e.pointerId);

  function wheel(e: WheelEvent) {
    e.preventDefault();
    zoomTo(framing.zoom * (1 - e.deltaY * WHEEL_SPEED));
  }

  function key(e: KeyboardEvent) {
    const by = KEYS[e.key];
    if (!by) return;
    e.preventDefault();
    framing = dragged(photo, framing, by);
  }
</script>

{#snippet zoomButton(icon: "minus" | "plus", by: number, label: string)}
  <button
    type="button"
    class="bg-surface-2 hover:bg-surface-2-hover grid size-11 shrink-0 place-items-center rounded-xl transition-[background-color,scale] duration-150 active:scale-92 disabled:opacity-40"
    aria-label={label}
    title={label}
    disabled={by < 0 ? framing.zoom <= 1 : framing.zoom >= MAX_ZOOM}
    onclick={() => step(by)}>
    <Icon name={icon} class="h-5 w-5" />
  </button>
{/snippet}

<div class="flex w-full max-w-75 flex-col gap-3">
  <canvas
    bind:this={canvas}
    width={CANVAS_SIZE}
    height={CANVAS_SIZE}
    role="application"
    tabindex="0"
    aria-label={m.profile_photo_frame()}
    class="bg-surface-2 aspect-square w-full cursor-grab touch-none rounded-3xl active:cursor-grabbing"
    onpointerdown={press}
    onpointermove={move}
    onpointerup={release}
    onpointercancel={release}
    onwheel={wheel}
    onkeydown={key}></canvas>
  <p class="text-soft text-center text-sm">{m.profile_photo_drag()}</p>
  <div class="flex items-center gap-2">
    {@render zoomButton("minus", -ZOOM_STEP, m.profile_photo_zoom_out())}
    <input
      type="range"
      min="1"
      max={MAX_ZOOM}
      step="0.01"
      value={framing.zoom}
      aria-label={m.profile_photo_zoom()}
      class="h-8 min-w-0 flex-1 accent-(--btn)"
      oninput={(e) => zoomTo(e.currentTarget.valueAsNumber)} />
    {@render zoomButton("plus", ZOOM_STEP, m.profile_photo_zoom_in())}
  </div>
</div>
