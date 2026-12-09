<script lang="ts">
  import { page } from "$app/state";
  import { getPrivacySettings } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import ProfileView from "#lib/profile/ProfileView.svelte";
  import { resolveProfilePreview } from "#lib/profile/profile-preview.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { ProfilePreviewAudience } from "@loomkeep/shared/enums";

  let username = $derived(page.params.username ?? "");

  // Your own public page is always a preview: without one the API would
  // answer as yourself and show everything.
  const ownPage = $derived(
    appConfig.socialEnabled && auth.user?.username === username,
  );

  const settingsQuery = createApiQuery(() => ({
    key: keys.privacy.settings(),
    fetch: getPrivacySettings,
    enabled: ownPage,
    errorToast: true,
  }));
  const audiences = $derived(settingsQuery.data?.previewAudiences);
  // Nobody sees a Figurant: the stranger view shows them just that.
  const preview = $derived(
    audiences &&
      (resolveProfilePreview(page.url.searchParams.get("as"), audiences) ??
        ProfilePreviewAudience.STRANGER),
  );
</script>

<svelte:head>
  <title>@{username} · {m.common_loomkeep()}</title>
</svelte:head>

{#if !ownPage}
  <ProfileView {username} publicView />
{:else if audiences && preview}
  <ProfileView {username} publicView {preview} previewAudiences={audiences} />
{/if}
