<script lang="ts">
  import ImportWizard from "#lib/import/ImportWizard.svelte";
  import { m } from "#lib/paraglide/messages.js";
</script>

<ImportWizard source="listenbrainz">
  {#snippet intro()}
    <a
      href="https://listenbrainz.org/settings/export/"
      target="_blank"
      rel="noopener noreferrer"
      class="link-accent">
      {m.settings_import_listenbrainz_intro()}
    </a>
    {m.settings_import_listenbrainz_hint()}
  {/snippet}
</ImportWizard>
