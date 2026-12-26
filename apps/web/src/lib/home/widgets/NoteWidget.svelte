<script lang="ts">
  import type { HomeWidgetBody } from "#lib/api/generated/contracts.js";
  import { HOME_WIDGETS } from "#lib/home/widgets.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import NotePaper from "./NotePaper.svelte";
  import WidgetShell from "../WidgetShell.svelte";

  let { widget }: { widget: HomeWidgetBody } = $props();

  const def = HOME_WIDGETS.note;
  const text = $derived(widget.config?.text?.trim() ?? "");
</script>

{#if isUiV2()}
  <NotePaper {widget} />
{:else}
  <WidgetShell icon={def.icon} title={def.title()}>
    {#if text}
      <p
        class="no-scrollbar h-full overflow-y-auto text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
        {text}
      </p>
    {:else}
      <p
        class="text-dim flex h-full items-center justify-center text-center text-sm">
        {m.home_note_empty()}
      </p>
    {/if}
  </WidgetShell>
{/if}
