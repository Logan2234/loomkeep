<script lang="ts">
  import ImportWizard from "#lib/import/ImportWizard.svelte";
  import { m } from "#lib/paraglide/messages.js";
</script>

<ImportWizard source="opml">
  {#snippet intro()}
    <a
      href="https://support.pocketcasts.com/article/opml-export"
      target="_blank"
      rel="noopener noreferrer"
      class="link-accent">
      {m.settings_import_opml_intro()}
    </a>
    {m.settings_import_opml_hint()}
  {/snippet}
</ImportWizard>
