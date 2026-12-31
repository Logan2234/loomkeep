<script lang="ts">
  import { isDomainOffered } from "#lib/work/domain-availability.js";
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";

  import SettingsSection from "../components/SettingsSection.svelte";
  import MigrationExportCard from "./MigrationExportCard.svelte";
  import SettingsLinkRow from "../components/SettingsLinkRow.svelte";
  import { sectionHref } from "../nav";

  import { page } from "$app/state";
  import {
    exportMyData,
    exportMyDataCsv,
    getLibraryDomainCounts,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { downloadBlob, datedFilename } from "#lib/ui/download.js";
  import { m } from "#lib/paraglide/messages.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { Domain } from "@loomkeep/shared/enums";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";

  const exportMut = createApiMutation(() => ({
    mutate: exportMyData,
    onSuccess: (data) => {
      downloadBlob(
        JSON.stringify(data, null, 2),
        "application/json",
        datedFilename(`loomkeep-export`, "json"),
      );
      toast.success(m.settings_export_success());
    },
  }));

  const countsQuery = createApiQuery(() => ({
    key: keys.library.domainCounts(),
    fetch: getLibraryDomainCounts,
    enabled: true,
  }));
  const counts = $derived(countsQuery.data ?? {});

  const CSV_DOMAINS: {
    domain: Domain;
    label: string;
    slug: string;
    comingSoon?: boolean;
  }[] = [
    {
      domain: Domain.MEDIA,
      label: m.settings_export_media_label(),
      slug: "media",
    },
    { domain: Domain.BOOKS, label: DOMAINS.BOOKS.label, slug: "books" },
    { domain: Domain.GAMES, label: DOMAINS.GAMES.label, slug: "games" },
    { domain: Domain.MUSIC, label: DOMAINS.MUSIC.label, slug: "music" },
    {
      domain: Domain.PODCASTS,
      label: DOMAINS.PODCASTS.label,
      slug: "podcasts",
    },
    {
      domain: Domain.BOARDGAMES,
      label: DOMAINS.BOARDGAMES.label,
      slug: "boardgames",
      comingSoon: true,
    },
  ];

  const csvExportMut = createApiMutation(() => ({
    mutate: (args: { domain: Domain; slug: string }) =>
      exportMyDataCsv(args.domain),
    onSuccess: ({ csv }, args) => {
      downloadBlob(
        csv,
        "text/csv",
        datedFilename(`loomkeep-${args.slug}`, "csv"),
      );
      toast.success(m.settings_export_success());
    },
  }));

  function downloadCsv(domain: Domain, slug: string) {
    csvExportMut.mutate({ domain, slug });
  }

  const exportingCsv = (domain: Domain) =>
    csvExportMut.loading && csvExportMut.variables?.domain === domain;

  // A domain the instance closed stays listed while it still holds works:
  // they remain the member's to take away.
  const exportableDomains = $derived(
    CSV_DOMAINS.filter(
      (d) =>
        !d.comingSoon &&
        (isDomainOffered(d.domain) || (counts[d.domain] ?? 0) > 0),
    ),
  );
  const plannedDomains = CSV_DOMAINS.filter((d) => d.comingSoon)
    .map((d) => d.label)
    .join(", ");
</script>

<SettingsSection slug="export" subtitle={false}>
  <div class="space-y-10">
    {@render blocks()}
    <MigrationExportCard />
  </div>

  <p class="setting-heading">
    {m.settings_go_further()}
  </p>
  <ul class="setting-list">
    <li>
      <SettingsLinkRow icon="eye" href={sectionHref("export/what-we-know")}>
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">
            {m.settings_data_overview_title()}
          </span>
          <span
            class="text-dim block truncate text-sm max-lg:whitespace-normal">
            {m.settings_data_overview_link_description()}
          </span>
        </span>
      </SettingsLinkRow>
    </li>
  </ul>
</SettingsSection>

{#snippet blocks()}
  <section
    id="export-json"
    use:flashAnchor={{ anchor: "export-json", hash: page.url.hash }}
    class="setting-panel max-md:bg-btn/13 p-5 md:flex md:items-center md:gap-6 md:p-6">
    <div class="min-w-0 flex-1">
      <h2 class="setting-title">{m.settings_export_all_title()}</h2>
      <p class="text-soft mt-1 text-[0.9375rem]">
        {m.settings_export_all_body()}
      </p>
      {#if exportMut.error}
        <p class="text-danger mt-2 text-sm">{exportMut.error}</p>
      {/if}
    </div>
    <button
      class="btn btn-primary max-md:mt-4"
      disabled={exportMut.loading}
      onclick={() => exportMut.mutate()}>
      <Icon name="download" class="h-4.5 w-4.5" />
      <BusyLabel
        busy={exportMut.loading}
        done={!exportMut.error}
        busyLabel={m.settings_export_action_loading()}>
        {m.common_download()}
      </BusyLabel>
    </button>
  </section>

  <section
    id="export-csv"
    use:flashAnchor={{ anchor: "export-csv", hash: page.url.hash }}
    class="rounded-[18px]">
    <h2 class="setting-title">{m.settings_export_csv_title()}</h2>
    <p class="text-soft mt-0.5 mb-3 text-[0.9375rem]">
      {m.settings_export_csv_hint()}
    </p>
    <ul class="setting-rows">
      {#each exportableDomains as d (d.domain)}
        {@const count = counts[d.domain] ?? 0}
        <li class="flex items-center gap-4">
          <span class="setting-mark" style:color={DOMAINS[d.domain].accent}>
            <Icon name={DOMAINS[d.domain].icon} class="h-5 w-5" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="font-semibold">{d.label}</p>
            {#if count > 0}
              <p class="text-soft text-[0.9375rem]">
                {count > 1
                  ? m.settings_domain_tracked_many({ count })
                  : m.settings_domain_tracked_one({ count })}
              </p>
            {/if}
          </div>
          <button
            class="btn btn-ghost shrink-0"
            aria-label={`${d.label} (CSV)`}
            disabled={csvExportMut.loading}
            onclick={() => downloadCsv(d.domain, d.slug)}>
            <Icon name="download" class="h-4 w-4" />
            <BusyLabel
              busy={exportingCsv(d.domain)}
              done={!csvExportMut.error}
              busyLabel={m.settings_export_action_loading()}>
              CSV
            </BusyLabel>
          </button>
        </li>
      {/each}
    </ul>
    {#if plannedDomains}
      <p class="text-dim mt-3 text-sm">
        {m.settings_export_coming_soon_label({ domains: plannedDomains })}
      </p>
    {/if}
    {#if csvExportMut.error}
      <p class="text-danger mt-2 text-sm">{csvExportMut.error}</p>
    {/if}
  </section>
{/snippet}
