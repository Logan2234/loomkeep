<script lang="ts">
  import { TMDB_API } from "#lib/constants/external-links.js";
  import ImportWizard from "#lib/import/ImportWizard.svelte";
  import { m } from "#lib/paraglide/messages.js";
</script>

<ImportWizard source="tmdb">
  {#snippet intro()}
    <a
      href={TMDB_API}
      target="_blank"
      rel="noopener noreferrer"
      class="link-accent">
      {m.settings_import_tmdb_intro()}
    </a>. {m.settings_import_tmdb_hint()}
  {/snippet}
</ImportWizard>
