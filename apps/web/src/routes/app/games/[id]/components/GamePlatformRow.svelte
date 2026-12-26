<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import Dropdown from "#lib/ui/Dropdown.svelte";
  import TrackingRow from "#lib/work/stage/TrackingRow.svelte";
  import GamePlatformItems from "./GamePlatformItems.svelte";

  // Where the game is played, in "My tracking".
  let {
    platform,
    platforms,
    onChange,
  }: {
    platform: string | null;
    platforms: string[];
    onChange: (platform: string | null) => void;
  } = $props();
</script>

<div class="ruled-row">
  <Dropdown placement="bottom-start" role="menu" class="min-w-60">
    {#snippet trigger({ open, toggle, onkeydown })}
      <TrackingRow
        class="w-full"
        icon="gamepad"
        title={platform ?? m.game_platform_add()}
        detail={platform && m.game_platform_title()}
        quiet={!platform}
        aria-haspopup="menu"
        aria-expanded={open}
        {onkeydown}
        onclick={toggle} />
    {/snippet}
    {#snippet children({ close })}
      <GamePlatformItems {platform} {platforms} {close} {onChange} />
    {/snippet}
  </Dropdown>
</div>
