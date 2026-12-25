<script lang="ts">
  // The widget catalog, sorted by what each widget is for — what you're in
  // the middle of, what's coming, your collections, then what arranges the
  // page — so composing a home page reads top to bottom.
  import { TAG_V2 } from "#lib/ui/tone.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { currentHomeGate } from "#lib/home/gate.js";
  import { HOME_WIDGET_GROUPS, HOME_WIDGETS } from "#lib/home/widgets.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { HomeWidgetType } from "@loomkeep/shared/contracts";
  import { fly } from "svelte/transition";

  let {
    placed,
    onpick,
    onclose,
  }: {
    /** Kinds already on the page — a kind that isn't repeatable is greyed out. */
    placed: ReadonlySet<HomeWidgetType>;
    onpick: (type: HomeWidgetType) => void;
    onclose: () => void;
  } = $props();

  const v2 = isUiV2();

  const isTaken = (def: (typeof HOME_WIDGETS)[HomeWidgetType]) =>
    !def.repeatable && placed.has(def.type);
  const unavailable = (def: (typeof HOME_WIDGETS)[HomeWidgetType]) =>
    isTaken(def) || !!def.comingSoon;

  const gate = $derived(currentHomeGate());
  const groups = $derived(
    HOME_WIDGET_GROUPS.map((group) => ({
      ...group,
      widgets: group.types
        .map((type) => HOME_WIDGETS[type])
        .filter((def) => def.available(gate))
        // What can still be added comes first.
        .sort((a, b) =>
          v2 ? Number(unavailable(a)) - Number(unavailable(b)) : 0,
        ),
    })).filter((group) => group.widgets.length > 0),
  );

  const reduced = prefersReducedMotion();
</script>

<Modal title={m.home_editor_add()} wide {onclose}>
  <p class="text-dim -mt-2 mb-5 text-sm">{m.home_catalog_intro()}</p>

  <div class="space-y-6">
    {#each groups as group, g (group.id)}
      <section
        in:fly|global={{
          y: 8,
          duration: reduced ? 0 : 220,
          delay: reduced ? 0 : g * 60,
        }}>
        <div
          class="border-border v2:mb-2.5 v2:flex v2:flex-wrap v2:items-baseline v2:gap-x-2.5 v2:border-0 v2:pb-0 mb-3 border-b pb-2">
          <h4
            class="font-display v2:font-sans v2:text-base v2:font-semibold text-sm font-bold">
            {group.title()}
          </h4>
          <p class="text-dim v2:text-soft v2:text-sm text-xs">
            {group.description()}
          </p>
        </div>
        <ul class="grid gap-2 sm:grid-cols-2">
          {#each group.widgets as def (def.type)}
            {@const taken = isTaken(def)}
            <li>
              <button
                type="button"
                class="group hover:border-accent hover:bg-surface-2 border-border v2:rounded-[14px] v2:border-transparent v2:bg-surface-2 v2:p-3.5 v2:hover:bg-surface-2-hover v2:disabled:bg-transparent v2:disabled:opacity-100 flex h-full w-full items-start gap-3 rounded-xl border p-3 text-left transition-[border-color,background-color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
                disabled={unavailable(def)}
                onclick={() => onpick(def.type)}>
                <span
                  class="bg-accent/10 text-accent v2:h-6 v2:w-6 v2:bg-transparent grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-transform group-hover:scale-110 {v2 &&
                  unavailable(def)
                    ? 'text-dim!'
                    : ''}">
                  <Icon name={def.icon} class="h-5 w-5" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      class="v2:text-base text-sm font-semibold {v2 &&
                      unavailable(def)
                        ? 'text-soft'
                        : ''}">
                      {def.title()}
                    </span>
                    {#if def.comingSoon}
                      <span
                        class="bg-surface-2 text-dim rounded-full px-2 py-0.5 text-[0.6rem] font-bold {TAG_V2}">
                        {m.common_coming_soon()}
                      </span>
                    {:else if taken && v2}
                      <span class="text-success ml-auto">
                        <Icon name="check" class="h-4.5 w-4.5" />
                        <span class="sr-only">
                          {m.home_editor_already_added()}
                        </span>
                      </span>
                    {:else if taken}
                      <span class="text-dim text-[0.7rem]">
                        {m.home_editor_already_added()}
                      </span>
                    {/if}
                  </span>
                  <span class="text-dim v2:text-sm mt-0.5 block text-xs">
                    {def.description()}
                  </span>
                </span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
</Modal>
