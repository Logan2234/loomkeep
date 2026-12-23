<script lang="ts">
  import { firstEmoji, LINK_ICONS, linkIcon } from "#lib/home/link-icons.js";
  import LinkIcon from "#lib/home/LinkIcon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import Icon from "#lib/ui/Icon.svelte";

  let {
    value,
    name,
    onpick,
  }: {
    /** As stored: an icon of the set, an emoji, or nothing for the globe. */
    value: string | undefined;
    /** The link's own name. */
    name: string;
    onpick: (icon: string | undefined) => void;
  } = $props();

  const drawn = $derived(linkIcon(value));
  const label = $derived(m.home_quick_links_icon({ name }));

  const SUGGESTED = ["🍿", "🎬", "🎮", "📚", "🎧", "🎲"];
  const CELL =
    "flex h-9 max-md:h-12 items-center justify-center rounded-lg transition-colors";
  let typed = $state("");

  function type(event: Event & { currentTarget: HTMLInputElement }) {
    const emoji = firstEmoji(event.currentTarget.value);
    typed = emoji ?? "";
    if (emoji) onpick(emoji);
  }
</script>

<Dropdown
  role="presentation"
  sheetTitle={label}
  class="w-64 overflow-y-auto! p-3">
  {#snippet trigger({ open, toggle, onkeydown })}
    <button
      type="button"
      class="bg-surface-2 hover:bg-surface-2-hover grid h-9 w-9 shrink-0 place-items-center rounded-[10px] transition-colors"
      aria-label={label}
      title={label}
      aria-expanded={open}
      data-escape-consumer={open ? "" : undefined}
      onclick={(event) => {
        // The sortable row keeps the pointer from focusing it, and Escape
        // would then close the dialog rather than this panel.
        event.currentTarget.focus();
        toggle(event);
      }}
      {onkeydown}>
      <LinkIcon {...drawn} />
    </button>
  {/snippet}
  {#snippet children({ close })}
    {@const pick = (icon: string | undefined) => {
      onpick(icon);
      close();
    }}
    <div class="grid grid-cols-6 gap-1">
      {#each LINK_ICONS as icon (icon)}
        {@const on = !drawn.emoji && drawn.icon === icon}
        <button
          type="button"
          class="{CELL} {on
            ? 'bg-surface-2 text-accent'
            : 'text-soft hover:bg-hover'}"
          aria-label={icon}
          aria-pressed={on}
          onclick={() => pick(icon === "globe" ? undefined : icon)}>
          <Icon name={icon} class="h-5 w-5" />
        </button>
      {/each}
    </div>
    <label class="mt-2 mb-1 flex items-center justify-between gap-2">
      <span class="text-dim text-sm">{m.home_quick_links_icon_own()}</span>
      <input
        class="input h-9 w-12 px-1 py-0 text-center text-lg"
        name="emoji"
        autocomplete="off"
        value={typed}
        oninput={type} />
    </label>
    <div class="grid grid-cols-6 gap-1">
      {#each SUGGESTED as emoji (emoji)}
        <button
          type="button"
          class="{CELL} text-lg leading-none {drawn.emoji === emoji
            ? 'bg-surface-2'
            : 'hover:bg-hover'}"
          aria-pressed={drawn.emoji === emoji}
          onclick={() => pick(emoji)}>
          {emoji}
        </button>
      {/each}
    </div>
  {/snippet}
</Dropdown>
