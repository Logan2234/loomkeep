<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import type { MigrationExportDto } from "#lib/api/generated/contracts.js";
  import { page } from "$app/state";
  import { exportForGoodreads, exportForLetterboxd } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import ProviderMark from "#lib/work/ProviderMark.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import { downloadBlob, datedFilename } from "#lib/ui/download.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import type { ProviderBrandKey } from "#lib/work/provider-brands.js";

  type Service = "letterboxd" | "goodreads";

  const SERVICES: {
    id: Service;
    brand: ProviderBrandKey;
    name: string;
    action: string;
    description: string;
  }[] = [
    {
      id: "letterboxd",
      brand: "letterboxd",
      name: "Letterboxd",
      action: "Letterboxd",
      description: m.settings_export_letterboxd_description(),
    },
    {
      id: "goodreads",
      brand: "goodreads",
      name: "Goodreads · StoryGraph",
      action: "Goodreads",
      description: m.settings_export_goodreads_description(),
    },
  ];

  let withReviews = $state(false);
  let letterboxdFiles = $state<string[]>([]);

  // Browsers drop some of several downloads fired in the same tick.
  const DOWNLOAD_GAP_MS = 300;

  async function downloadAll({ files }: MigrationExportDto) {
    const date = new Date();

    for (const [index, file] of files.entries()) {
      if (index > 0) {
        await new Promise((resolve) => setTimeout(resolve, DOWNLOAD_GAP_MS));
      }
      downloadBlob(
        file.csv,
        "text/csv",
        datedFilename(`loomkeep-${file.name}`, "csv", date),
      );
    }
  }

  const exportMut = createApiMutation(() => ({
    mutate: (service: Service) =>
      service === "letterboxd"
        ? exportForLetterboxd(withReviews)
        : exportForGoodreads(withReviews),
    onSuccess: (data, service) => {
      if (data.files.length === 0) {
        toast.show(m.settings_export_services_empty());
        return;
      }

      void downloadAll(data);
      if (service === "letterboxd") {
        letterboxdFiles = data.files.map((f) => f.name);
      }
      toast.success(m.settings_export_success());
    },
  }));
</script>

<section
  id="export-services"
  use:flashAnchor={{ anchor: "export-services", hash: page.url.hash }}
  class="setting-block">
  <h2 class="setting-title">
    {m.settings_export_services_title()}
  </h2>
  <p
    class="text-dim v2:text-soft v2:mt-0.5 v2:mb-3 v2:text-[0.9375rem] mt-1 max-w-xl text-sm">
    {m.settings_export_services_body()}
  </p>
  <div class={isUiV2() ? "setting-rows" : "contents"}>
    <div
      class="setting-row border-border v2:mt-0 v2:items-center mt-4 flex items-start gap-4 border-t py-4">
      <div class="min-w-0 flex-1">
        <p class="v2:text-base v2:font-semibold text-sm font-medium">
          {m.settings_export_reviews_label()}
        </p>
        <p
          class="text-dim v2:text-soft v2:text-[0.9375rem] mt-0.5 max-w-xl text-xs">
          {m.settings_export_reviews_hint()}
        </p>
      </div>
      <Switch
        label={m.settings_export_reviews_label()}
        checked={withReviews}
        onChange={(value) => (withReviews = value)} />
    </div>

    {#each SERVICES as service (service.id)}
      <div
        class="border-border flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t py-4 last:pb-0">
        <div class="flex min-w-0 flex-[1_1_14rem] items-start gap-3">
          <span class="setting-mark">
            <ProviderMark
              brand={service.brand}
              decorative
              class="v2:mt-0 mt-0.5 h-5 w-5 shrink-0" />
          </span>
          <div class="min-w-0">
            <p class="v2:font-semibold font-medium">{service.name}</p>
            <p class="text-dim text-sm">{service.description}</p>
          </div>
        </div>
        <button
          class="btn btn-ghost"
          disabled={exportMut.loading}
          onclick={() => exportMut.mutate(service.id)}>
          <Icon name="download" class="mr-1.5 inline h-4 w-4" />
          <BusyLabel
            busy={exportMut.loading && exportMut.variables === service.id}
            done={!exportMut.error}
            busyLabel={m.settings_export_action_loading()}>
            {service.action}
          </BusyLabel>
        </button>
      </div>
    {/each}
  </div>

  {#if letterboxdFiles.length > 1}
    <p class="bg-surface-2 mt-4 rounded-lg px-3 py-2.5 text-sm">
      {m.settings_export_letterboxd_notice({
        count: letterboxdFiles.length,
        files: letterboxdFiles.join(", "),
      })}
    </p>
  {/if}

  {#if exportMut.error}
    <p class="text-danger mt-2 text-sm">{exportMut.error}</p>
  {/if}
</section>
