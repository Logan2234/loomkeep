<script lang="ts">
  import CopyLabel from "#lib/ui/CopyLabel.svelte";
  import QrCode from "#lib/ui/QrCode.svelte";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";

  import { m } from "#lib/paraglide/messages.js";
  import Icon from "../ui/Icon.svelte";
  import Modal from "../ui/Modal.svelte";
  import { canShareLink, profileUrl, shareLink } from "#lib/share/share.js";

  let {
    username,
    displayName,
    onclose,
  }: { username: string; displayName: string; onclose: () => void } = $props();

  let url = $derived(profileUrl(username));
  const copyFeedback = new CopyFeedback();
  const copied = $derived(copyFeedback.value === true);
  $effect(() => () => copyFeedback.reset());

  async function copyLink() {
    await copyFeedback.copy(url, true);
  }
</script>

<Modal title={m.share_profile_title()} {onclose}>
  <div class="flex flex-col items-center gap-4">
    <QrCode text={url} />

    <p class="text-dim max-w-xs text-center text-sm">
      {m.share_profile_hint()}
    </p>

    <div class="flex w-full flex-col gap-2">
      {#if canShareLink()}
        <button
          class="btn btn-primary w-full"
          onclick={() => shareLink({ title: displayName, url })}>
          <Icon name="share" class="h-4 w-4" />
          {m.share_profile_share_with()}
        </button>
      {/if}
      <button class="btn btn-ghost w-full" onclick={copyLink}>
        <CopyLabel
          copied={!!copied}
          label={m.common_copy_link()}
          copiedLabel={m.common_link_copied()}
          icon="link" />
      </button>
    </div>
  </div>
</Modal>
