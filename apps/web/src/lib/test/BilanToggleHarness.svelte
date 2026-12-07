<script lang="ts">
  // The subscriptions bilan beside the services toggle of Settings › My
  // services, without the rest of that page.
  import SubscriptionsBilan from "#lib/ee/subscriptions/SubscriptionsBilan.svelte";
  import { createWatchProviderToggle } from "#lib/media/watch-provider-toggle.svelte.js";

  let { providerId }: { providerId: number } = $props();
  const picker = createWatchProviderToggle();
</script>

<button type="button" onclick={() => picker.toggle(providerId)}>Toggle</button>
<SubscriptionsBilan />
