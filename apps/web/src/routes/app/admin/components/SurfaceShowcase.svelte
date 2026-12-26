<script lang="ts">
  import Figure from "#lib/stats/Figure.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Pill from "#lib/ui/Pill.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import BlockRow from "../../settings/components/BlockRow.svelte";
</script>

<div class="grid gap-6 xl:grid-cols-2">
  <div class="grid grid-cols-2 gap-3 self-start">
    <Figure value={42} label={m.admin_components_sample_title_one()} />
    <Figure
      value={12}
      unit="h"
      label={m.admin_components_sample_title_two()}
      hint={m.admin_components_sample_meta()} />
    <Figure value={0} label={m.admin_components_sample_title_three()} />
    <Figure value={7} label={m.admin_components_sample_title_four()}>
      {#snippet action()}
        <Icon name="chevron-right" class="text-dim h-4 w-4" />
      {/snippet}
    </Figure>
  </div>
  <div class="bg-surface self-start rounded-2xl p-1">
    <BlockRow
      icon="library"
      title={m.admin_components_sample_title_one()}
      detail={m.admin_components_banner_neutral()}
      onclick={() => {}} />
    <BlockRow
      icon="globe"
      title={m.admin_components_sample_title_two()}
      detail={m.admin_components_option_long()}
      note={m.admin_components_banner_info()}
      aside={rowTag} />
    <BlockRow title={m.admin_components_sample_title_three()} />
  </div>
</div>

{#snippet rowTag()}<Pill tone="success" small>
    {m.common_active()}
  </Pill>{/snippet}
