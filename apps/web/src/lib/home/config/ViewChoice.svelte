<script lang="ts">
  import { getSavedViews } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { m } from "#lib/paraglide/messages.js";
  import Icon from "#lib/ui/Icon.svelte";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import ChoiceRows from "./ChoiceRows.svelte";

  let {
    viewId,
    onchange,
  }: { viewId: string | undefined; onchange: (viewId: string) => void } =
    $props();

  const viewsQuery = createApiQuery(() => ({
    key: keys.savedViews.all(),
    fetch: getSavedViews,
  }));
  const options = $derived(
    orderedDomains(auth.user?.domainOrder)
      .filter(isDomainEnabled)
      .flatMap((domain) =>
        (viewsQuery.data ?? [])
          .filter((view) => view.domain === domain)
          .map((view) => ({
            value: view.id,
            label: view.name,
            hint: DOMAINS[domain].label,
            icon: DOMAINS[domain].icon,
          })),
      ),
  );
</script>

{#if viewsQuery.loading}
  <div class="skeleton h-34 rounded-[14px]"></div>
{:else if options.length === 0}
  <p class="text-dim text-sm">{m.home_saved_view_config_none()}</p>
{:else}
  <ChoiceRows
    label={m.home_saved_view_config_pick()}
    {options}
    value={viewId}
    {onchange}>
    {#snippet leading(option)}
      <Icon name={option.icon} class="text-soft h-5 w-5" />
    {/snippet}
  </ChoiceRows>
{/if}
