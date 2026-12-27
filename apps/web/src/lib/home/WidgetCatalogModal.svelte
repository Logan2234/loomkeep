<script lang="ts">
  // The widget catalog, sorted by what each widget is for — what you're in
  // the middle of, what's coming, your collections, then what arranges the
  // page — so composing a home page reads top to bottom.
  import { TAG } from "#lib/ui/tone.js";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { currentHomeGate } from "#lib/home/gate.js";
  import { HOME_WIDGET_GROUPS, HOME_WIDGETS } from "#lib/home/widgets.js";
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
        .sort((a, b) => Number(unavailable(a)) - Number(unavailable(b))),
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
          class="border-border mb-2.5 flex flex-wrap items-baseline gap-x-2.5 border-0 pb-0">
          <h4 class="font-sans text-base font-semibold">
            {group.title()}
          </h4>
          <p class="text-soft text-sm">
            {group.description()}
          </p>
        </div>
        <ul class="grid gap-2 sm:grid-cols-2">
          {#each group.widgets as def (def.type)}
            {@const taken = isTaken(def)}
            <li>
              <button
                type="button"
                class="group bg-surface-2 hover:bg-surface-2-hover flex h-full w-full items-start gap-3 rounded-[14px] border border-transparent p-3.5 text-left transition-[border-color,background-color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:bg-transparent disabled:opacity-100"
                disabled={unavailable(def)}
                onclick={() => onpick(def.type)}>
                <span
                  class="text-accent grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-transparent transition-transform group-hover:scale-110 {unavailable(
                    def,
                  )
                    ? 'text-dim!'
                    : ''}">
                  <Icon name={def.icon} class="h-5 w-5" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      class="text-base font-semibold {unavailable(def)
                        ? 'text-soft'
                        : ''}">
                      {def.title()}
                    </span>
                    {#if def.comingSoon}
                      <span class="text-dim {TAG}">
                        {m.common_coming_soon()}
                      </span>
                    {:else if taken}
                      <span class="text-success ml-auto">
                        <Icon name="check" class="h-4.5 w-4.5" />
                        <span class="sr-only">
                          {m.home_editor_already_added()}
                        </span>
                      </span>
                    {/if}
                  </span>
                  <span class="text-dim mt-0.5 block text-sm">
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
