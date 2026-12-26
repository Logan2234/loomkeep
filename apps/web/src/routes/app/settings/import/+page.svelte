<script lang="ts">
  import type { ImportAvailabilityDto } from "#lib/api/generated/contracts.js";
  import { getImportAvailability, getLastImportRun } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { page } from "$app/state";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import RelativeTime from "#lib/ui/RelativeTime.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import {
    IMPORT_SOURCE_BRANDS,
    IMPORTS_DEFINITION,
  } from "#lib/constants/import-sources.js";
  import {
    isDomainEnabled,
    orderedDomains,
  } from "#lib/work/domain-availability.js";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import { m } from "#lib/paraglide/messages.js";
  import SettingsSection from "../components/SettingsSection.svelte";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import type { ImportSourceDescriptor } from "#lib/types/import-descriptor.js";
  import { Domain } from "@loomkeep/shared/enums";
  import { type ImportSource } from "@loomkeep/shared/contracts";

  const v2 = isUiV2();

  const groups = Object.entries(IMPORTS_DEFINITION).reduce(
    (prev, [importType, descriptor]) => {
      if (importType === "csv") return prev;
      if (!prev[descriptor.domain]) {
        prev[descriptor.domain] = [];
      }

      prev[descriptor.domain].push({
        ...descriptor,
        type: importType as ImportSource,
      });

      return prev;
    },
    {} as Record<Domain, (ImportSourceDescriptor & { type: ImportSource })[]>,
  );

  const orderedGroups = $derived(
    orderedDomains(auth.user?.domainOrder)
      .filter((domain) => groups[domain]?.length)
      .map((domain) => ({ domain, sources: groups[domain] })),
  );

  // A source absent from this map needs no server config of its own, so it
  // reads as available until proven otherwise — avoids flashing every
  // configured source as unavailable while the check is in flight (or on
  // a failed check — best-effort, no errorToast).
  const availabilityQuery = createApiQuery(() => ({
    key: keys.import.availability(),
    fetch: getImportAvailability,
  }));
  const availability = $derived<ImportAvailabilityDto>(
    availabilityQuery.data ?? {},
  );

  // "Did it work?" is the question people come back here with, and the
  // source list can't answer it. The last run does, before anything else.
  const lastRunQuery = createApiQuery(() => ({
    key: keys.import.lastRun(),
    fetch: getLastImportRun,
  }));
  const lastRun = $derived(lastRunQuery.data?.run ?? null);
  const lastRunOk = $derived(lastRun?.status === "SUCCESS");
  const lastRunSource = $derived(
    lastRun
      ? (IMPORTS_DEFINITION[lastRun.sourceId]?.label ?? lastRun.sourceId)
      : "",
  );
</script>

<SettingsSection slug="import">
  {#if lastRunQuery.loading}
    <div class="skeleton mb-8 h-18 rounded-xl"></div>
  {:else if lastRun}
    <div
      class="inset-card v2:border-0 v2:bg-transparent v2:p-0 mb-8 flex flex-wrap items-center gap-3 p-4 {lastRunOk
        ? 'border-success/50 bg-success/5'
        : 'border-danger/50 bg-danger/5'}">
      <Icon
        name={lastRunOk ? "check" : "warning"}
        class="h-5 w-5 shrink-0 {lastRunOk ? 'text-success' : 'text-danger'}" />
      <div class="min-w-48 flex-1">
        <p class="font-semibold">
          {lastRunOk
            ? m.settings_import_last_run_title({ source: lastRunSource })
            : m.settings_import_last_run_failed({ source: lastRunSource })}
        </p>
        <p class="text-dim text-sm">
          <RelativeTime iso={lastRun.finishedAt} class="timecode" />
          {#if lastRunOk}
            ·
            {lastRun.itemCount > 1
              ? m.settings_import_history_items_many({
                  count: lastRun.itemCount,
                })
              : m.settings_import_history_items_one({
                  count: lastRun.itemCount,
                })}
          {/if}
        </p>
      </div>
      <a
        id="import-history"
        href="/app/settings/import/history"
        use:flashAnchor={{ anchor: "import-history", hash: page.url.hash }}
        class="shrink-0 {v2 ? 'link-accent' : 'btn btn-ghost btn-sm'}">
        {m.settings_import_history_action()}
        {#if !v2}<Icon name="chevron-right" class="h-3.5 w-3.5" />{/if}
      </a>
    </div>
  {:else}
    <EmptyState class="mb-8 px-5 py-8">
      <Icon name="download" class="text-accent mx-auto h-5 w-5" />
      <p class="mt-2 text-sm">{m.settings_import_none_yet()}</p>
    </EmptyState>
  {/if}

  <div class="v2:gap-9 flex flex-col gap-8">
    <section>
      {#if !v2}
        <p class="timecode mb-3 flex items-center gap-2 text-xs uppercase">
          {m.settings_import_any_domain()}
        </p>
      {/if}
      {@render sourceCard({ ...IMPORTS_DEFINITION.csv, type: "csv" }, null)}
    </section>
    {#each orderedGroups as { domain, sources } (domain)}
      {#if isDomainEnabled(domain)}
        {#if v2}
          {@const now = sources.filter((source) => !source.comingSoon)}
          {@const soon = sources.filter((source) => source.comingSoon)}
          <section>
            <h2 class="setting-title mb-3 flex items-center gap-2.5">
              <Icon name={DOMAINS[domain].icon} class="h-5 w-5" />
              {DOMAINS[domain].label}
            </h2>
            {#if now.length > 0}
              <div class="grid gap-2.5 sm:grid-cols-2">
                {#each now as source (source.label)}
                  {@render sourceCard(source, domain)}
                {/each}
              </div>
            {/if}
            {#if soon.length > 0}
              <p class="text-dim text-sm {now.length > 0 ? 'mt-3' : ''}">
                {m.settings_import_coming_soon()}
                {#each soon as source, i (source.label)}
                  <span
                    id={`import-source-${source.type}`}
                    class="rounded"
                    use:flashAnchor={{
                      anchor: `import-source-${source.type}`,
                      hash: page.url.hash,
                    }}>
                    {source.label}
                  </span>{i < soon.length - 1 ? ", " : ""}
                {/each}
              </p>
            {/if}
          </section>
        {:else}
          <section>
            <p class="timecode mb-3 flex items-center gap-2 text-xs uppercase">
              {DOMAINS[domain].label}
            </p>
            <div class="flex flex-col gap-2">
              {#each sources as source (source.label)}
                {@render sourceCard(source, domain)}
              {/each}
            </div>
          </section>
        {/if}
      {/if}
    {/each}
  </div>
</SettingsSection>

{#snippet sourceCard(
  source: ImportSourceDescriptor & { type: ImportSource },
  domain: Domain | null,
)}
  {@const available = !source.comingSoon && availability[source.type] !== false}
  {#if !source.comingSoon && available}
    <a
      id={`import-source-${source.type}`}
      use:flashAnchor={{
        anchor: `import-source-${source.type}`,
        hash: page.url.hash,
      }}
      href={source.href}
      class="go-row border-border bg-bg hover:border-accent hover:bg-surface-2 v2:border-transparent v2:bg-surface v2:gap-3.5 v2:rounded-[14px] v2:p-3.5 flex items-center gap-3 rounded-lg border p-4 transition-colors">
      {@render sourceMark(source.type, domain, "text-accent")}
      <span class="flex-1">
        <span class="flex items-center gap-2 font-semibold">
          {source.label}
          {#if source.newBadgeKey && isFeatureNew(source.newBadgeKey)}
            <NewBadge />
          {/if}
        </span>
        <span class="text-dim v2:text-soft v2:block v2:leading-snug text-sm">
          {source.description}
        </span>
      </span>
      <Icon
        name="chevron-right"
        class="go-chevron text-dim v2:h-4 v2:w-4 h-5 w-5" />
    </a>
  {:else}
    <div
      id={`import-source-${source.type}`}
      use:flashAnchor={{
        anchor: `import-source-${source.type}`,
        hash: page.url.hash,
      }}
      class="border-border bg-bg v2:border-transparent v2:bg-surface v2:gap-3.5 v2:rounded-[14px] v2:p-3.5 flex items-center gap-3 rounded-lg border p-4 opacity-60">
      {@render sourceMark(source.type, domain, "text-dim")}
      <span class="flex-1">
        <span class="flex items-center gap-2 font-semibold">
          {source.label}
          {#if source.newBadgeKey && isFeatureNew(source.newBadgeKey)}
            <NewBadge />
          {/if}
        </span>
        <span class="text-dim v2:text-soft v2:block v2:leading-snug text-sm">
          {source.description}
        </span>
      </span>
      <span
        class="bg-surface-2 text-dim rounded-full px-2.5 py-0.5 text-xs font-semibold">
        {source.comingSoon ? m.common_coming_soon() : m.common_unavailable()}
      </span>
    </div>
  {/if}
{/snippet}

{#snippet sourceMark(type: ImportSource, domain: Domain | null, tone: string)}
  {@const brand = IMPORT_SOURCE_BRANDS[type]}
  {#if brand}
    <ProviderMark
      {brand}
      decorative
      class="go-mark v2:h-8 v2:w-8 h-6 w-6 shrink-0" />
  {:else}
    <Icon
      name={domain ? DOMAINS[domain].icon : "table"}
      class="go-mark {tone} v2:mx-0.5 v2:h-7 v2:w-7 h-6 w-6" />
  {/if}
{/snippet}
