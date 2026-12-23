<script lang="ts">
  // The three user-list toggles behind buttons: they need a component
  // (useQueryClient, $effect) to run in.
  import { auth } from "#lib/auth/auth.svelte.js";
  import { createWatchProviderToggle } from "#lib/media/watch-provider-toggle.svelte.js";
  import { createListenServiceToggle } from "#lib/music/listen-service-toggle.svelte.js";
  import { createDomainToggle } from "#lib/work/domain-toggle.svelte.js";
  import { LISTEN_SERVICES } from "@loomkeep/shared/contracts";
  import { Domain } from "@loomkeep/shared/enums";

  const domains = createDomainToggle();
  const services = createListenServiceToggle();
  const providers = createWatchProviderToggle();
</script>

{#each Object.values(Domain) as domain (domain)}
  <button type="button" onclick={() => domains.toggle(domain)}>{domain}</button>
{/each}
{#each LISTEN_SERVICES as service (service)}
  <button type="button" onclick={() => services.toggle(service)}>
    {service}
  </button>
{/each}
{#each [1, 2, 3] as id (id)}
  <button type="button" onclick={() => providers.toggle(id)}>{id}</button>
{/each}
<output aria-label="domains">{auth.user?.enabledDomains.join()}</output>
<output aria-label="services">{auth.user?.listenServices.join()}</output>
<output aria-label="providers">{auth.user?.watchProviderIds.join()}</output>
{#if domains.error ?? services.error ?? providers.error}
  <p role="alert">{domains.error ?? services.error ?? providers.error}</p>
{/if}
