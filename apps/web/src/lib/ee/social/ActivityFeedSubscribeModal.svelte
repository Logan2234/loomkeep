<script lang="ts">
  import { API_URL } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getActivityFeedToken, regenerateActivityFeedToken } from "../api";
  import CopyLinkButton from "../feeds/CopyLinkButton.svelte";
  import FeedLinksModal from "../feeds/FeedLinksModal.svelte";
  import FeedStep from "../feeds/FeedStep.svelte";

  let { onclose }: { onclose: () => void } = $props();
</script>

<FeedLinksModal
  title={m.activity_feed_subscribe_button()}
  tokenKey={keys.activityFeedSubscribe.token()}
  getToken={getActivityFeedToken}
  regenerateToken={regenerateActivityFeedToken}
  confirm={m.activity_feed_link_regenerate_confirm()}
  privacy={m.activity_feed_private_short()}
  {onclose}>
  {#snippet children(token)}
    {@const url = `${API_URL}/social/activity.atom?token=${token}`}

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
  {/snippet}
</FeedLinksModal>
