<script lang="ts">
  import type {
    HomePhoneWidgetBody,
    HomeWidgetConfigBody,
  } from "#lib/api/generated/contracts.js";
  import {
    resetHomePhoneLayout,
    saveHomePhoneLayout,
  } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import { dragShift, dropIndex } from "#lib/home/drag-order.js";
  import { currentHomeGate } from "#lib/home/gate.js";
  import { LayoutAutosave } from "#lib/home/layout-autosave.svelte.js";
  import {
    PHONE_WIDGET_TYPES,
    resolvePhoneLayout,
  } from "#lib/home/phone-layout.js";
  import { HOME_WIDGETS, isWidgetShown } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { HomeWidgetType } from "@loomkeep/shared/contracts";
  import { tick } from "svelte";
  import { flip } from "svelte/animate";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Modal from "#lib/ui/Modal.svelte";
  import WidgetConfigModal from "./WidgetConfigModal.svelte";
  import WidgetSettings from "./WidgetSettings.svelte";

  let {
    ondone,
  }: {
    /** Customising on the home itself: leaves it, once everything is saved. */
    ondone?: () => void;
  } = $props();

  // The phone home's editor (HOM-04): a list in reading order instead of the
  // desktop grid. Every change is saved at once — a phone has no room for a
  // "save" bar. On the home itself (V2), they can be undone one by one.
  const gate = $derived(currentHomeGate());
  const reduced = prefersReducedMotion();
  let draft = $state<HomePhoneWidgetBody[]>(
    $state.snapshot(resolvePhoneLayout(auth.user?.homePhoneLayout, gate)),
  );
  let announcement = $state("");
  let configuring = $state<string | null>(null);
  let confirmingReset = $state(false);

  const saveMut = createApiMutation(() => ({
    mutate: (widgets: HomePhoneWidgetBody[]) =>
      saveHomePhoneLayout({ widgets }),
    errorToast: true,
  }));
  const resetMut = createApiMutation(() => ({
    mutate: () => resetHomePhoneLayout(),
    onSuccess: () => {
      draft = resolvePhoneLayout(null, gate);
      confirmingReset = false;
    },
    successToast: m.home_editor_reset_done(),
    errorToast: true,
  }));

  interface PageState {
    widgets: HomePhoneWidgetBody[];
    /** The page nobody edited, which keeps following the enabled domains. */
    isDefault: boolean;
  }
  let isDefault = $state(!auth.user?.homePhoneLayout);
  const pageState = (): PageState => ({
    widgets: $state.snapshot(draft),
    isDefault,
  });
  const autosave = new LayoutAutosave<PageState>((page) =>
    page.isDefault
      ? resetHomePhoneLayout()
      : saveHomePhoneLayout({ widgets: page.widgets }),
  );

  function commit(next: HomePhoneWidgetBody[]) {
    const before = pageState();
    draft = next;
    isDefault = false;
    if (ondone) autosave.change(before, pageState());
    else saveMut.mutate($state.snapshot(next));
  }

  function undo() {
    const previous = autosave.undo();
    if (!previous) return;
    draft = previous.widgets;
    isDefault = previous.isDefault;
    announcement = m.home_editor_undone();
  }

  function reset() {
    if (!ondone) return resetMut.mutate();
    const before = pageState();
    draft = resolvePhoneLayout(null, gate);
    isDefault = true;
    autosave.change(before, pageState());
    confirmingReset = false;
  }

  async function done() {
    await autosave.settled();
    ondone?.();
  }

  const title = (type: HomeWidgetType) => HOME_WIDGETS[type].title();
  const addable = $derived(
    PHONE_WIDGET_TYPES.filter(
      (type) =>
        isWidgetShown(type, gate) &&
        (HOME_WIDGETS[type].repeatable || !draft.some((w) => w.type === type)),
    ),
  );

  function add(type: HomeWidgetType) {
    const id = `${type}-${Date.now().toString(36)}`;
    commit([...draft, { id, type }]);
    announcement = m.home_editor_added({ name: title(type) });
    if (HOME_WIDGETS[type].configurable) configuring = id;
  }

  function remove(widget: HomePhoneWidgetBody) {
    commit(draft.filter((w) => w.id !== widget.id));
    announcement = m.home_editor_removed({ name: title(widget.type) });
  }

  function move(index: number, to: number) {
    if (to < 0 || to >= draft.length || to === index) return;
    const next = [...draft];
    const [widget] = next.splice(index, 1);
    next.splice(to, 0, widget);
    commit(next);
    announcement = m.home_phone_editor_moved({
      name: title(widget.type),
      position: to + 1,
    });
  }

  // Dragging by the handle: the row follows the finger while the rows it
  // passes slide out of its way; the list is reordered, and saved, only when
  // it's let go — moving rows in the DOM mid-drag made the row jump.
  let dragging = $state<{
    id: string;
    offset: number;
    from: number;
    to: number;
    height: number;
  } | null>(null);
  // The frame the drop lands in: transforms clear as the order changes, so
  // nothing may animate between the two.
  let dropping = $state(false);
  let list = $state<HTMLElement>();

  function startDrag(event: PointerEvent, widget: HomePhoneWidgetBody) {
    if (event.button !== 0 || !list) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const from = draft.findIndex((w) => w.id === widget.id);
    const rects = [...list.querySelectorAll<HTMLElement>("[data-row]")].map(
      (row) => row.getBoundingClientRect(),
    );
    const self = rects[from];
    const startCenter = self.top + self.height / 2;
    dragging = {
      id: widget.id,
      offset: 0,
      from,
      to: from,
      height: self.height,
    };

    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      dragging.offset = e.clientY - startY;
      const center = startCenter + dragging.offset;
      dragging.to = dropIndex(rects, from, center);
    };
    const onUp = async () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      const to = dragging?.to ?? from;
      dropping = true;
      dragging = null;
      if (to !== from) move(from, to);
      await tick();
      requestAnimationFrame(() => (dropping = false));
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  }

  const shiftOf = (index: number) =>
    dragging
      ? dragShift(index, dragging.from, dragging.to, dragging.height)
      : 0;

  function onHandleKey(event: KeyboardEvent, index: number) {
    if (event.key === "ArrowUp") move(index, index - 1);
    else if (event.key === "ArrowDown") move(index, index + 1);
    else return;
    event.preventDefault();
  }

  const configured = $derived(draft.find((w) => w.id === configuring));

  const applyConfig = (id: string, config: HomeWidgetConfigBody) =>
    commit(draft.map((w) => (w.id === id ? { ...w, config } : w)));
</script>

{#if ondone}
  <!-- Under the bar PageHeader leaves once scrolled away. -->
  <div
    class="bg-bg/95 sticky top-[calc(env(safe-area-inset-top)+3rem)] z-20 -mx-5 mb-2 flex items-center gap-2 px-5 py-2 backdrop-blur">
    <p class="text-dim min-w-0 flex-1 text-sm">{m.home_editor_autosave()}</p>
    <button
      type="button"
      class="btn btn-ghost px-3"
      disabled={!autosave.canUndo}
      onclick={undo}>
      {m.common_undo()}
    </button>
    <button type="button" class="btn btn-primary px-3" onclick={done}>
      {m.common_finish()}
    </button>
  </div>
{/if}

<p class="text-dim mb-4 text-sm">{m.home_phone_editor_note()}</p>

<h2 class="text-dim mb-2 px-1 text-sm font-semibold">
  {m.home_phone_editor_placed()}
</h2>
<ul class="inset-card divide-border divide-y" bind:this={list}>
  {#each draft as widget, index (widget.id)}
    {@const def = HOME_WIDGETS[widget.type]}
    <li
      data-row
      class="bg-surface relative flex min-h-14 items-center gap-2 px-2 py-1.5 {dragging?.id ===
      widget.id
        ? 'z-10 rounded-xl shadow-lg'
        : ''} {dragging && dragging.id !== widget.id && !reduced
        ? 'transition-transform duration-200 ease-out'
        : ''}"
      style:transform={dragging?.id === widget.id
        ? `translateY(${dragging.offset}px)`
        : shiftOf(index)
          ? `translateY(${shiftOf(index)}px)`
          : undefined}
      animate:flip={{ duration: reduced || dragging || dropping ? 0 : 200 }}>
      <button
        type="button"
        class="text-dim grid h-11 w-9 shrink-0 cursor-grab touch-none place-items-center"
        aria-label={m.home_editor_move({ name: def.title() })}
        onpointerdown={(e) => startDrag(e, widget)}
        onkeydown={(e) => onHandleKey(e, index)}>
        <Icon name="grip" class="h-5 w-5" />
      </button>
      <Icon name={def.icon} class="text-accent h-5 w-5 shrink-0" />
      <span class="min-w-0 flex-1">
        <span class="block truncate font-semibold">{def.title()}</span>
        <span class="text-dim block truncate text-sm">{def.description()}</span>
      </span>
      {#if def.configurable}
        <button
          type="button"
          class="text-dim hover:text-fg hover:bg-surface-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg transition-colors"
          aria-label={m.home_editor_configure({ name: def.title() })}
          onclick={() => (configuring = widget.id)}>
          <Icon name="gear" class="h-5 w-5" />
        </button>
      {/if}
      <button
        type="button"
        class="text-dim hover:text-danger hover:bg-surface-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-40"
        aria-label={m.home_editor_remove({ name: def.title() })}
        disabled={draft.length === 1}
        onclick={() => remove(widget)}>
        <Icon name="minus" class="h-5 w-5" />
      </button>
    </li>
  {/each}
</ul>

{#if addable.length > 0}
  <h2 class="text-dim mt-6 mb-2 px-1 text-sm font-semibold">
    {m.home_phone_editor_addable()}
  </h2>
  <ul class="inset-card divide-border divide-y">
    {#each addable as type (type)}
      {@const def = HOME_WIDGETS[type]}
      <li class="flex min-h-14 items-center gap-3 py-1.5 pr-2 pl-4">
        <Icon name={def.icon} class="text-accent h-5 w-5 shrink-0" />
        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold">{def.title()}</span>
          <span class="text-dim block truncate text-sm">
            {def.description()}
          </span>
        </span>
        <button
          type="button"
          class="text-accent hover:bg-surface-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg transition-colors"
          aria-label={m.home_editor_add() + " : " + def.title()}
          onclick={() => add(type)}>
          <Icon name="plus" class="h-5 w-5" />
        </button>
      </li>
    {/each}
  </ul>
{/if}

{#if ondone ? !isDefault : auth.user?.homePhoneLayout}
  <div class="mt-6 flex justify-center">
    <button
      type="button"
      class="btn btn-ghost"
      onclick={() => (confirmingReset = true)}>
      {m.home_editor_reset()}
    </button>
  </div>
{/if}

<p class="sr-only" aria-live="polite">{announcement}</p>

{#snippet configuredIcon()}
  {#if configured}
    <Icon
      name={HOME_WIDGETS[configured.type].icon}
      class="text-accent h-6 w-6 shrink-0" />
  {/if}
{/snippet}

{#if configured && ondone}
  <Modal
    title={title(configured.type)}
    leading={configuredIcon}
    onclose={() => (configuring = null)}>
    <WidgetSettings
      phone
      widget={configured}
      onchange={(config) => applyConfig(configured.id, config)} />
  </Modal>
{:else if configured}
  <WidgetConfigModal
    phone
    widget={{ ...configured, x: 0, y: 0, w: 12, h: 1 }}
    onapply={(config) => applyConfig(configured.id, config)}
    onclose={() => (configuring = null)} />
{/if}

{#if confirmingReset}
  <ConfirmationModal
    title={m.home_editor_reset()}
    icon="refresh"
    message={m.home_editor_reset_confirm()}
    busy={resetMut.loading}
    onConfirm={reset}
    onCancel={() => (confirmingReset = false)} />
{/if}
