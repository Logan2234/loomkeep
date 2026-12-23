<script lang="ts">
  import { auth } from "#lib/auth/auth.svelte.js";
  import InviteFriendModal from "#lib/chat/InviteFriendModal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { scanProfile } from "#lib/profile/scan-profile.js";
  import ScanProfileModal from "#lib/profile/ScanProfileModal.svelte";
  import ShareProfileModal from "#lib/profile/ShareProfileModal.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import type { IconName } from "#lib/types/icon-name.js";

  let inviting = $state(false);
  let sharing = $state(false);
  let scanning = $state(false);

  // The scanner points a phone at another phone, as it did on the profile.
  const shortcuts = $derived(
    [
      appConfig.registrationEnabled && {
        icon: "user-plus" as IconName,
        label: m.chat_invite_title(),
        run: () => (inviting = true),
      },
      {
        icon: "qr-code" as IconName,
        label: m.members_my_qr(),
        run: () => (sharing = true),
      },
      layout.compact && {
        icon: "camera" as IconName,
        label: m.members_scan(),
        run: () => scanProfile(() => (scanning = true)),
      },
    ].filter((s) => s !== false),
  );
</script>

<ul
  class="v2:md:flex v2:md:max-w-none grid gap-2 md:max-w-md"
  style:grid-template-columns={`repeat(${shortcuts.length}, minmax(0, 1fr))`}>
  {#each shortcuts as shortcut (shortcut.icon)}
    <li>
      <button
        type="button"
        class="group/shortcut bg-surface hover:bg-surface-2 v2:bg-surface-2 v2:hover:bg-border v2:rounded-[10px] v2:md:h-11 v2:md:flex-row v2:md:gap-2 v2:md:px-4.5 v2:md:py-0 v2:md:text-sm flex w-full flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-xs font-semibold transition-colors duration-150"
        onclick={shortcut.run}>
        <span
          class="bg-accent/10 text-accent v2:h-5 v2:w-5 v2:bg-transparent v2:text-current grid h-9 w-9 place-items-center rounded-full transition-[scale] duration-200 group-hover/shortcut:scale-110 motion-reduce:transition-none">
          <Icon name={shortcut.icon} class="h-4.5 w-4.5" />
        </span>
        {shortcut.label}
      </button>
    </li>
  {/each}
</ul>

{#if inviting}
  <InviteFriendModal onclose={() => (inviting = false)} />
{/if}
{#if sharing && auth.user}
  <ShareProfileModal
    username={auth.user.username}
    displayName={auth.user.displayName}
    onclose={() => (sharing = false)} />
{/if}
{#if scanning}
  <ScanProfileModal onclose={() => (scanning = false)} />
{/if}
