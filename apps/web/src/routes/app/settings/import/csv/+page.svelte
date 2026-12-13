<script lang="ts">
  import { CSV_IMPORT_TEMPLATE } from "#lib/import/csv-template.js";
  import ImportWizard from "#lib/import/ImportWizard.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { downloadBlob } from "#lib/ui/download.js";
  import Icon from "#lib/ui/Icon.svelte";
</script>

<ImportWizard source="csv">
  {#snippet intro()}
    {m.settings_import_csv_hint()}
    <button
      type="button"
      class="btn btn-ghost btn-sm mt-2 flex"
      onclick={() =>
        downloadBlob(
          CSV_IMPORT_TEMPLATE,
          "text/csv",
          "loomkeep-import-template.csv",
        )}>
      <Icon name="download" class="h-4 w-4" />
      {m.settings_import_csv_template()}
    </button>
  {/snippet}
</ImportWizard>
