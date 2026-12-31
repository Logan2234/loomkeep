<script lang="ts">
  import type { ImportAvailabilityDto } from "#lib/api/generated/contracts.js";
  import { getImportAvailability, getLastImportRun } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { page } from "$app/state";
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
      class="inset-card mb-8 flex flex-wrap items-center gap-3 border-0 bg-transparent p-0 {lastRunOk
        ? 'border-success/50 '
        : 'border-danger/50 '}">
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
        class="link-accent shrink-0">
        {m.settings_import_history_action()}
      </a>
    </div>
  {:else}
    <EmptyState class="mb-8 px-5 py-8">
      <Icon name="download" class="text-accent mx-auto h-5 w-5" />
      <p class="mt-2 text-sm">{m.settings_import_none_yet()}</p>
    </EmptyState>
  {/if}

  <div class="flex flex-col gap-9">
    <section>
      {@render sourceCard({ ...IMPORTS_DEFINITION.csv, type: "csv" }, null)}
    </section>
    {#each orderedGroups as { domain, sources } (domain)}
      {#if isDomainEnabled(domain)}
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
      class="go-row bg-surface flex items-center gap-3.5 rounded-[14px] border border-transparent p-3.5 transition-colors">
      {@render sourceMark(source.type, domain, "text-accent")}
      <span class="flex-1">
        <span class="flex items-center gap-2 font-semibold">
          {source.label}
          {#if source.newBadgeKey && isFeatureNew(source.newBadgeKey)}
            <NewBadge />
          {/if}
        </span>
        <span class="text-soft block text-sm leading-snug">
          {source.description}
        </span>
      </span>
      <Icon name="chevron-right" class="go-chevron text-dim h-4 w-4" />
    </a>
  {:else}
    <div
      id={`import-source-${source.type}`}
      use:flashAnchor={{
        anchor: `import-source-${source.type}`,
        hash: page.url.hash,
      }}
      class="bg-surface flex items-center gap-3.5 rounded-[14px] border border-transparent p-3.5 opacity-60">
      {@render sourceMark(source.type, domain, "text-dim")}
      <span class="flex-1">
        <span class="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
          {source.label}
          {#if source.newBadgeKey && isFeatureNew(source.newBadgeKey)}
            <NewBadge />
          {/if}
          <span class="contents lg:hidden">{@render offBadge(source)}</span>
        </span>
        <span class="text-soft block text-sm leading-snug">
          {source.description}
        </span>
      </span>
      <!-- Beside the name on a phone or a tablet, where it would squeeze it. -->
      <span class="hidden lg:contents">{@render offBadge(source)}</span>
    </div>
  {/if}
{/snippet}

{#snippet offBadge(source: ImportSourceDescriptor)}
  <span
    class="bg-surface-2 text-dim rounded-full px-2.5 py-0.5 text-xs font-semibold">
    {source.comingSoon ? m.common_coming_soon() : m.common_unavailable()}
  </span>
{/snippet}

{#snippet sourceMark(type: ImportSource, domain: Domain | null, tone: string)}
  {@const brand = IMPORT_SOURCE_BRANDS[type]}
  {#if brand}
    <ProviderMark {brand} decorative class="go-mark h-8 w-8 shrink-0" />
  {:else}
    <Icon
      name={domain ? DOMAINS[domain].icon : "table"}
      class="go-mark {tone} mx-0.5 h-7 w-7 " />
  {/if}
{/snippet}
