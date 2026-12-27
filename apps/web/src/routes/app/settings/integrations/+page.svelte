<script lang="ts">
  import type { ApiKeyDto } from "#lib/api/generated/contracts.js";
  import { page } from "$app/state";
  import {
    getApiKeyQuota,
    getApiKeys,
    revokeAllApiKeys,
    revokeApiKey,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import PremiumLockBadge from "#lib/premium/PremiumLockBadge.svelte";
  import Tooltip from "#lib/ui/Tooltip.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { DOCS_URL } from "#lib/constants/external-links.js";
  import ArrFeedModal from "#lib/ee/arr/ArrFeedModal.svelte";
  import { arrDomains, arrToolNames } from "#lib/ee/arr/arr-tools.js";
  import CalendarSubscribeModal from "#lib/ee/calendar/CalendarSubscribeModal.svelte";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import { useEeLock } from "#lib/ee/license.svelte.js";
  import ActivityFeedSubscribeModal from "#lib/ee/social/ActivityFeedSubscribeModal.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import SettingsSection from "../components/SettingsSection.svelte";
  import { expiryState, RECIPES, type Recipe } from "./api-key-form";
  import ApiKeyCreateModal from "./components/ApiKeyCreateModal.svelte";
  import ApiKeyListSkeleton from "./components/ApiKeyListSkeleton.svelte";
  import ApiKeyRow from "./components/ApiKeyRow.svelte";
  import { RECIPE_LABELS } from "./recipes";

  const apiKeysQuery = createApiQuery(() => ({
    key: keys.apiKeys.all(),
    fetch: getApiKeys,
  }));
  const apiKeys = $derived(apiKeysQuery.data ?? []);
  const quotaQuery = createApiQuery(() => ({
    key: keys.apiKeys.quota(),
    fetch: getApiKeyQuota,
  }));
  const quota = $derived(quotaQuery.data);

  let creating = $state(false);
  let recipe = $state<Recipe | null>(null);
  let revoking = $state<ApiKeyDto | null>(null);
  let revokingAll = $state(false);
  let subscription = $state<"calendar" | "activity" | "arr" | null>(null);

  const revokeMut = createApiMutation(() => ({
    mutate: (id: string) => revokeApiKey(id),
    invalidates: invalidate.apiKeys(),
    onSuccess: () => (revoking = null),
  }));

  const revokeAllMut = createApiMutation(() => ({
    mutate: revokeAllApiKeys,
    invalidates: invalidate.apiKeys(),
    onSuccess: () => (revokingAll = false),
  }));

  const eeLock = useEeLock();

  const links = $derived([
    {
      id: "calendar" as const,
      icon: "calendar" as IconName,
      label: m.settings_subscription_links_calendar(),
      formats: m.settings_subscription_links_calendar_formats(),
    },
    // The activity feed is part of the social surface.
    ...(appConfig.socialEnabled
      ? [
          {
            id: "activity" as const,
            icon: "activity" as IconName,
            label: m.settings_subscription_links_activity(),
            formats: m.settings_subscription_links_activity_formats(),
          },
        ]
      : []),
    ...(arrDomains().media || arrDomains().music
      ? [
          {
            id: "arr" as const,
            icon: "download" as IconName,
            label: arrToolNames(),
            formats: arrFormats(),
            isNew: isFeatureNew("arr-feeds"),
          },
        ]
      : []),
  ]);

  function arrFormats(): string {
    const { media, music } = arrDomains();
    if (media && music) return m.settings_arr_row_formats_all();
    return music
      ? m.settings_arr_row_formats_music()
      : m.settings_arr_row_formats();
  }
</script>

<SettingsSection slug="integrations">
  <section
    id="api-keys"
    use:flashAnchor={{ anchor: "api-keys", hash: page.url.hash }}
    class="flex flex-col gap-3 rounded-lg">
    <h2 class="font-display v2:text-xl text-lg font-bold">
      {m.settings_api_keys_title()}
    </h2>
    <Banner variant="info">
      {m.settings_api_keys_info()}
      <a
        href={`${DOCS_URL}/api/`}
        target="_blank"
        rel="noopener noreferrer"
        class="link-accent">
        {m.settings_api_keys_docs_link()}
      </a>
      {#if quota}
        <br />
        {m.settings_api_keys_limit({ count: quota.perMinute })}
        {#if quota.premiumPerMinute}
          {m.settings_api_keys_limit_premium({
            count: quota.premiumPerMinute,
          })}
        {/if}
      {/if}
    </Banner>

    {#if !appConfig.publicApiEnabled}
      <Banner variant="warning">{m.settings_api_keys_api_disabled()}</Banner>
    {/if}

    {#if apiKeysQuery.loading}
      <ApiKeyListSkeleton />
    {:else if apiKeysQuery.error}
      <p class="text-danger text-sm">{apiKeysQuery.error}</p>
    {:else if apiKeys.length === 0}
      <EmptyState art="key" title={m.settings_api_keys_empty_title()}>
        <p class="text-sm">{m.settings_api_keys_empty_body()}</p>
        <button
          type="button"
          class="btn btn-primary mt-4"
          onclick={() => (creating = true)}>
          <Icon name="plus" class="h-4 w-4" />
          {m.settings_api_keys_create()}
        </button>
      </EmptyState>
    {:else}
      <div class="flex justify-end gap-2">
        <button
          type="button"
          class="btn btn-ghost btn-sm text-danger"
          onclick={() => (revokingAll = true)}>
          {m.settings_api_keys_revoke_all()}
        </button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          onclick={() => (creating = true)}>
          <Icon name="plus" class="h-4 w-4" />
          {m.settings_api_keys_create()}
        </button>
      </div>
      <div class="setting-list">
        {#each apiKeys as apiKey (apiKey.id)}
          <ApiKeyRow {apiKey} onrevoke={(key) => (revoking = key)} />
        {/each}
      </div>
    {/if}

    <div class="v2:mt-6 mt-3 flex flex-col gap-2">
      <h3 class="v2:text-base text-sm font-semibold">
        {m.settings_api_keys_recipes_title()}
        <span class="text-dim font-normal">
          · {m.settings_api_keys_recipes_hint()}
        </span>
      </h3>
      <div class="grid gap-2 sm:grid-cols-3">
        {#each RECIPES as item (item.id)}
          <button
            type="button"
            class="inset-card hover:border-accent/60 flex flex-col gap-0.5 p-3 text-left transition-colors motion-reduce:transition-none"
            onclick={() => {
              recipe = item;
              creating = true;
            }}>
            <span class="text-sm font-semibold">
              {RECIPE_LABELS[item.id].name()}
            </span>
            <span class="text-dim text-xs">
              {RECIPE_LABELS[item.id].description()}
            </span>
          </button>
        {/each}
      </div>
    </div>
  </section>

  <section
    id="subscription-links"
    use:flashAnchor={{ anchor: "subscription-links", hash: page.url.hash }}
    class="v2:mt-10 mt-8 flex flex-col gap-3 rounded-lg">
    <h2
      class="font-display v2:text-xl flex items-center gap-2 text-lg font-bold">
      {m.settings_subscription_links_title()}
      {#if eeLock.locked}
        <PremiumLockBadge />
      {/if}
    </h2>
    <p class="text-dim text-sm">
      {m.settings_subscription_links_description()}
    </p>
    <div class="setting-list">
      {#each links as link (link.id)}
        <div class="flex items-center gap-4 px-4 py-3">
          <span class="setting-mark">
            <Icon
              name={link.icon}
              class="text-dim v2:block v2:text-soft hidden h-5 w-5 shrink-0 sm:block" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="flex items-center gap-2 font-semibold">
              {link.label}
              {#if "isNew" in link && link.isNew}<NewBadge />{/if}
            </p>
            <p class="text-dim text-sm">{link.formats}</p>
          </div>
          {#snippet manage()}
            <button
              type="button"
              class="btn btn-ghost btn-sm shrink-0"
              disabled={eeLock.locked}
              onclick={() => (subscription = link.id)}>
              {m.common_manage()}
            </button>
          {/snippet}
          {#if eeLock.locked}
            <Tooltip text={m.premium_locked()} class="inline-flex shrink-0">
              {@render manage()}
            </Tooltip>
          {:else}
            {@render manage()}
          {/if}
        </div>
      {/each}
    </div>
  </section>
</SettingsSection>

{#if creating}
  <ApiKeyCreateModal
    {recipe}
    onclose={() => {
      creating = false;
      recipe = null;
    }} />
{/if}

{#if revoking}
  {@const expired = expiryState(revoking) === "expired"}
  <ConfirmationModal
    title={expired
      ? m.settings_api_keys_delete_title({ name: revoking.name })
      : m.settings_api_keys_revoke_title({ name: revoking.name })}
    icon="key"
    message={expired
      ? m.settings_api_keys_delete_body()
      : m.settings_api_keys_revoke_body()}
    confirmLabel={expired
      ? m.common_delete()
      : m.settings_api_keys_revoke_confirm()}
    danger
    busy={revokeMut.loading}
    onConfirm={() => revoking && revokeMut.mutate(revoking.id)}
    onCancel={() => (revoking = null)} />
{/if}

{#if revokingAll}
  <ConfirmationModal
    title={m.settings_api_keys_revoke_all_title()}
    icon="key"
    message={m.settings_api_keys_revoke_all_body()}
    confirmLabel={m.settings_api_keys_revoke_all()}
    danger
    busy={revokeAllMut.loading}
    onConfirm={() => revokeAllMut.mutate()}
    onCancel={() => (revokingAll = false)} />
{/if}

{#if subscription === "calendar"}
  <CalendarSubscribeModal onclose={() => (subscription = null)} />
{:else if subscription === "activity"}
  <ActivityFeedSubscribeModal onclose={() => (subscription = null)} />
{:else if subscription === "arr"}
  <ArrFeedModal onclose={() => (subscription = null)} />
{/if}
