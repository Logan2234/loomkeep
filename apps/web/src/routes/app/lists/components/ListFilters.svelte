<script lang="ts">
  import {
    LIST_KIND_LABEL,
    LIST_VISIBILITY_LABEL,
  } from "#lib/constants/list-labels.js";
  import LibraryFiltersButton from "#lib/library/LibraryFiltersButton.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import { ListKind, ListVisibility } from "@loomkeep/shared/enums";

  let {
    kinds = $bindable(),
    visibilities = $bindable(),
  }: { kinds: string[]; visibilities: string[] } = $props();

  const toggled = (values: string[], value: string) =>
    values.includes(value)
      ? values.filter((x) => x !== value)
      : [...values, value];
</script>

{#snippet group(
  label: string,
  options: [string, string][],
  picked: string[],
  onPick: (value: string) => void,
)}
  <div role="group" aria-label={label}>
    <p class="text-dim mb-2 text-sm">{label}</p>
    <div class="flex flex-wrap gap-1.5">
      {#each options as [value, text] (value)}
        <button
          type="button"
          class="chip {picked.includes(value) ? 'chip-on' : 'bg-hover'}"
          aria-pressed={picked.includes(value)}
          onclick={() => onPick(value)}>
          {text}
        </button>
      {/each}
    </div>
  </div>
{/snippet}

<Dropdown
  placement="bottom-end"
  role="presentation"
  sheetTitle={m.common_filters()}
  class="w-84">
  {#snippet trigger({ open, toggle })}
    <LibraryFiltersButton
      count={kinds.length + visibilities.length}
      expanded={open}
      onclick={toggle} />
  {/snippet}
  <div class="flex flex-col gap-5 p-4 max-md:px-5">
    {@render group(
      m.common_type(),
      Object.values(ListKind).map((kind) => [kind, LIST_KIND_LABEL[kind]]),
      kinds,
      (value) => (kinds = toggled(kinds, value)),
    )}
    {#if appConfig.socialEnabled}
      {@render group(
        m.common_visibility(),
        Object.values(ListVisibility).map((visibility) => [
          visibility,
          LIST_VISIBILITY_LABEL[visibility],
        ]),
        visibilities,
        (value) => (visibilities = toggled(visibilities, value)),
      )}
    {/if}
  </div>
</Dropdown>
