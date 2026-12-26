<script lang="ts">
  import { API_URL } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { getActivityFeedToken, regenerateActivityFeedToken } from "../api";
  import CopyLinkButton from "../feeds/CopyLinkButton.svelte";
  import FeedLink from "../feeds/FeedLink.svelte";
  import FeedLinksModal from "../feeds/FeedLinksModal.svelte";
  import FeedStep from "../feeds/FeedStep.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const v2 = isUiV2();
</script>

<FeedLinksModal
  title={m.activity_feed_subscribe_button()}
  tokenKey={keys.activityFeedSubscribe.token()}
  getToken={getActivityFeedToken}
  regenerateToken={regenerateActivityFeedToken}
  confirm={m.activity_feed_link_regenerate_confirm()}
  privacy={v2
    ? m.activity_feed_private_short()
    : m.activity_feed_subscription_private()}
  {onclose}>
  {#snippet children(token)}
    {@const url = `${API_URL}/social/activity.atom?token=${token}`}
    {#if v2}
      <p class="text-soft">{m.activity_feed_contents()}</p>
      <ol class="mt-5 flex flex-col gap-5">
        <FeedStep n={1} title={m.feed_step_copy()}>
          <div class="mt-2.5 flex flex-wrap gap-2">
            <CopyLinkButton {url} label={m.feed_copy_atom()} primary />
          </div>
        </FeedStep>
        <FeedStep n={2} title={m.feed_step_paste_reader()}>
          <p class="text-soft text-sm">{m.activity_feed_readers()}</p>
        </FeedStep>
      </ol>
    {:else}
      <p class="text-dim text-sm">
        {m.activity_feed_subscription_description()}
      </p>
      <div class="mt-4">
        <FeedLink {url} />
      </div>
    {/if}
  {/snippet}
</FeedLinksModal>
