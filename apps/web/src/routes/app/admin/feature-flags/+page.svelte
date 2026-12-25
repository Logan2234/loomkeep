<script lang="ts">
  import {
    getAdminFeatureFlags,
    updateAdminFeatureFlags,
  } from "#lib/api/client.js";
  import type { FeatureFlagsDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "#lib/ui/Banner.svelte";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";

  const flagsQuery = createApiQuery(() => ({
    key: keys.admin.featureFlags(),
    fetch: getAdminFeatureFlags,
    enabled: auth.isAdmin,
  }));

  // What the field holds until it's saved; the stored list otherwise.
  let draft = $state<string | null>(null);
  const emails = $derived(draft ?? flagsQuery.data?.uiV2Emails ?? "");

  const saveMut = createApiMutation(() => ({
    mutate: (body: FeatureFlagsDto) => updateAdminFeatureFlags(body),
    invalidates: invalidate.adminFeatureFlags(),
    successToast: m.admin_settings_saved(),
    onSuccess: () => (draft = null),
  }));

  function save(event: SubmitEvent) {
    event.preventDefault();
    saveMut.mutate({ uiV2Emails: emails });
  }
</script>

<div>
  <PageHeader
    icon="sparkles"
    title={m.admin_flags_title()}
    subtitle={m.admin_flags_subtitle()}
    back="/app/admin" />

  {#if saveMut.error}
    <Banner variant="error" class="mt-4">{saveMut.error}</Banner>
  {/if}

  {#if flagsQuery.loading}
    <CardRowSkeleton count={1} />
  {:else if flagsQuery.error}
    <QueryErrorBanner
      message={flagsQuery.error}
      queryKey={keys.admin.featureFlags()} />
  {:else if flagsQuery.data}
    <form
      class="card v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 mt-6 flex flex-col items-start gap-3 p-4"
      onsubmit={save}>
      <div>
        <label for="ui-v2-emails" class="block font-semibold">
          {m.admin_flags_ui_v2()}
        </label>
        <p id="ui-v2-emails-hint" class="text-dim text-sm">
          {m.admin_flags_ui_v2_hint()}
        </p>
      </div>
      <textarea
        id="ui-v2-emails"
        aria-describedby="ui-v2-emails-hint"
        class="input v2:max-w-xl min-h-24 w-full"
        maxlength="5000"
        value={emails}
        disabled={saveMut.loading}
        oninput={(e) => (draft = e.currentTarget.value)}></textarea>
      <button type="submit" class="btn btn-primary" disabled={saveMut.loading}>
        {m.common_save()}
      </button>
    </form>
  {/if}
</div>
