<script lang="ts">
  import { m } from "#lib/paraglide/messages.js";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";

  // No flag today: the next one brings its field here
  // (docs/adr/0009-in-app-feature-flags.md).
</script>

<div>
  <PageHeader
    icon="sparkles"
    title={m.admin_flags_title()}
    subtitle={m.admin_flags_subtitle()}
    back="/app/admin" />

  <EmptyState>{m.admin_flags_empty()}</EmptyState>
</div>
