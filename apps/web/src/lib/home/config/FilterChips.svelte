<script lang="ts" generics="T extends string">
  // What a widget keeps, among a few kinds. None picked means all of them, so
  // one turned on later shows up without editing the widget.
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { SelectOption } from "#lib/types/select-option.js";
  import Icon from "#lib/ui/Icon.svelte";

  let {
    options,
    values,
    onchange,
  }: {
    options: (SelectOption<T> & { icon: IconName })[];
    values: T[];
    onchange: (values: T[]) => void;
  } = $props();

  const toggle = (value: T) =>
    onchange(
      values.includes(value)
        ? values.filter((v) => v !== value)
        : [...values, value],
    );
</script>

<div
  role="group"
  aria-label={m.home_config_only()}
  class="flex flex-wrap gap-2">
  {#each options as option (option.value)}
    <button
      type="button"
      aria-pressed={values.includes(option.value)}
      class="bg-bg text-soft hover:bg-surface-2 hover:text-fg aria-pressed:bg-accent/15 aria-pressed:text-accent aria-pressed:hover:bg-accent/22 inline-flex min-h-10 items-center gap-2 rounded-xl pr-3.5 pl-3 text-[0.95rem] font-semibold transition-[background-color,color,scale] duration-150 active:scale-96"
      onclick={() => toggle(option.value)}>
      <Icon name={option.icon} class="h-4.5 w-4.5" />
      {option.label}
    </button>
  {/each}
</div>
<p class="text-dim mt-2 text-sm">{m.home_config_only_hint()}</p>
