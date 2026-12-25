<script lang="ts">
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import type { UpdateInstanceSettingsRequestDto } from "#lib/api/generated/contracts.js";
  import {
    getAdminDomainAccounts,
    getAdminInstanceSettings,
    updateAdminInstanceSettings,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { initConfig, loadInstanceContact } from "#lib/api/config.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import NewBadge from "#lib/premium/NewBadge.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { DOCS_URL } from "#lib/constants/external-links.js";
  import { isFeatureNew } from "#lib/shell/feature-badges.js";
  import { m } from "#lib/paraglide/messages.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { Domain } from "@loomkeep/shared/enums";
  import {
    API_RATE_LIMIT_BOUNDS,
    DOMAIN_SETTING,
    INSTANCE_TEXT_MAX_LENGTH,
    type InstanceDomain,
    type InstanceSettingKey,
  } from "@loomkeep/shared/contracts";

  type ToggleKey = Extract<
    InstanceSettingKey,
    | "socialEnabled"
    | "chatEnabled"
    | "gamificationEnabled"
    | "registrationEnabled"
    | "publicApiEnabled"
    | "updateCheckEnabled"
    | "telemetryEnabled"
    | "inactiveAccountDeletionEnabled"
    | "redirectVisitorsEnabled"
  >;
  type TextKey = Extract<
    InstanceSettingKey,
    | "instanceName"
    | "welcomeMessage"
    | "supportEmail"
    | "termsUrl"
    | "privacyUrl"
  >;
  type LimitKey = Extract<
    InstanceSettingKey,
    "apiRateLimitFree" | "apiRateLimitPremium"
  >;

  const settingsQuery = createApiQuery(() => ({
    key: keys.admin.instanceSettings(),
    fetch: getAdminInstanceSettings,
    enabled: auth.isAdmin,
  }));
  const settings = $derived(settingsQuery.data);
  // Best effort: without the counts, the switches work all the same.
  const accountsQuery = createApiQuery(() => ({
    key: keys.admin.domainAccounts(),
    fetch: getAdminDomainAccounts,
    enabled: auth.isAdmin,
  }));

  const saveMut = createApiMutation(() => ({
    mutate: (patch: UpdateInstanceSettingsRequestDto) =>
      updateAdminInstanceSettings(patch),
    invalidates: invalidate.adminInstanceSettings(),
    onSuccess: () => {
      toast.success(m.admin_settings_saved());
      // The app read these at startup: what they show or hide changes now.
      void initConfig();
      if (!isHostedInstance()) void loadInstanceContact();
    },
  }));

  // loomkeep.app has its own name, texts and retention rule.
  const hosted = isHostedInstance();

  const IDENTITY_ROWS: {
    key: TextKey;
    label: string;
    hint: string;
    type: "text" | "email" | "url" | "textarea";
  }[] = [
    {
      key: "instanceName",
      label: m.admin_settings_instance_name(),
      hint: m.admin_settings_instance_name_hint(),
      type: "text",
    },
    {
      key: "welcomeMessage",
      label: m.admin_settings_welcome(),
      hint: m.admin_settings_welcome_hint(),
      type: "textarea",
    },
    {
      key: "supportEmail",
      label: m.admin_settings_contact(),
      hint: m.admin_settings_contact_hint(),
      type: "email",
    },
  ];
  const LEGAL_ROWS: typeof IDENTITY_ROWS = [
    {
      key: "termsUrl",
      label: m.admin_settings_terms_url(),
      hint: m.admin_settings_url_hint(),
      type: "url",
    },
    {
      key: "privacyUrl",
      label: m.admin_settings_privacy_url(),
      hint: m.admin_settings_url_hint(),
      type: "url",
    },
  ];

  function saveText(
    key: TextKey,
    input: HTMLInputElement | HTMLTextAreaElement,
  ) {
    const value = input.value.trim();
    if (value === settings?.values[key]) return;
    saveMut.mutate({ [key]: value });
  }

  const FEATURES: {
    key: ToggleKey;
    label: string;
    hint: string;
  }[] = [
    {
      key: "socialEnabled",
      label: m.common_social(),
      hint: m.admin_settings_social_hint(),
    },
    {
      key: "chatEnabled",
      label: m.admin_settings_chat(),
      hint: m.admin_settings_chat_hint(),
    },
    {
      key: "gamificationEnabled",
      label: m.admin_settings_gamification(),
      hint: m.admin_settings_gamification_hint(),
    },
    {
      key: "registrationEnabled",
      label: m.admin_settings_registration(),
      hint: m.admin_settings_registration_hint(),
    },
    {
      key: "updateCheckEnabled",
      label: m.admin_settings_update_check(),
      hint: m.admin_settings_update_check_hint(),
    },
    {
      key: "telemetryEnabled",
      label: m.admin_settings_telemetry(),
      hint: m.admin_settings_telemetry_hint(),
    },
    ...(hosted
      ? []
      : [
          {
            key: "inactiveAccountDeletionEnabled" as const,
            label: m.admin_settings_inactive(),
            hint: m.admin_settings_inactive_hint(),
          },
        ]),
  ];
  const DOMAIN_ROWS: { domain: InstanceDomain; hint: string }[] = [
    { domain: Domain.MEDIA, hint: m.settings_domain_media_description() },
    { domain: Domain.GAMES, hint: m.settings_domain_games_description() },
    { domain: Domain.BOOKS, hint: m.settings_domain_books_description() },
    { domain: Domain.MUSIC, hint: m.settings_domain_music_description() },
    {
      domain: Domain.PODCASTS,
      hint: m.settings_domain_podcasts_description(),
    },
  ];
  // Mirrors the API's instanceDomains: on, and with its catalogue key.
  const offered = $derived(
    DOMAIN_ROWS.filter(({ domain }) => {
      const key = DOMAIN_SETTING[domain];
      return settings?.values[key] && !settings.missingEnv[key];
    }).map(({ domain }) => domain),
  );

  // No premium offer yet: a self-host has the one limit to set.
  const LIMITS: { key: LimitKey; label: string }[] = $derived(
    isHostedInstance()
      ? [
          { key: "apiRateLimitFree", label: m.admin_settings_rate_free() },
          {
            key: "apiRateLimitPremium",
            label: m.admin_settings_rate_premium(),
          },
        ]
      : [{ key: "apiRateLimitFree", label: m.admin_settings_rate_single() }],
  );

  function saveLimit(key: LimitKey, input: HTMLInputElement) {
    const value = Number(input.value);
    if (
      !Number.isInteger(value) ||
      value < API_RATE_LIMIT_BOUNDS.min ||
      value > API_RATE_LIMIT_BOUNDS.max ||
      value === settings?.values[key]
    ) {
      input.value = String(settings?.values[key] ?? "");
      return;
    }
    saveMut.mutate({ [key]: value });
  }
</script>

{#snippet locked(key: InstanceSettingKey)}
  {#if settings?.lockedBy[key]}
    <span class="text-dim mt-1 flex items-center gap-1 text-xs">
      <Icon name="lock" class="h-3 w-3" />
      {m.admin_settings_locked({ env: settings.lockedBy[key] })}
    </span>
  {/if}
{/snippet}

{#snippet textRows(rows: typeof IDENTITY_ROWS)}
  {#each rows as row (row.key)}
    <label class="v2:px-0 v2:py-3 flex flex-col gap-2 p-4">
      <span>
        <span class="block font-semibold">{row.label}</span>
        <span class="text-dim block text-sm">{row.hint}</span>
        {@render locked(row.key)}
      </span>
      {#if row.type === "textarea"}
        <textarea
          class="input v2:max-w-xl min-h-20"
          maxlength={INSTANCE_TEXT_MAX_LENGTH[row.key]}
          value={settings?.values[row.key] ?? ""}
          disabled={!!settings?.lockedBy[row.key] || saveMut.loading}
          onchange={(e) => saveText(row.key, e.currentTarget)}></textarea>
      {:else}
        <input
          type={row.type}
          class="input v2:max-w-xl"
          maxlength={INSTANCE_TEXT_MAX_LENGTH[row.key]}
          value={settings?.values[row.key] ?? ""}
          disabled={!!settings?.lockedBy[row.key] || saveMut.loading}
          onchange={(e) => saveText(row.key, e.currentTarget)} />
      {/if}
    </label>
  {/each}
{/snippet}

{#snippet toggleRow(key: ToggleKey, label: string, hint: string)}
  <div class="v2:px-0 v2:py-3 flex items-start gap-4 p-4">
    <div class="min-w-0 flex-1">
      <p class="font-semibold">
        {label}
      </p>
      <p class="text-dim text-sm">{hint}</p>
      {@render locked(key)}
    </div>
    <Switch
      {label}
      checked={settings?.values[key] ?? false}
      disabled={!!settings?.lockedBy[key] || saveMut.loading}
      onChange={(value) => saveMut.mutate({ [key]: value })} />
  </div>
{/snippet}

<div>
  <PageHeader
    icon="gear"
    title={m.admin_settings_title()}
    subtitle={m.admin_settings_subtitle()}
    back="/app/admin">
    {#snippet actions()}
      <a
        href={`${DOCS_URL}/self-hosting/instance-settings/`}
        target="_blank"
        rel="noopener noreferrer"
        class="btn btn-ghost shrink-0">
        <Icon name="book-open" class="h-4 w-4" />
        {m.admin_docs_link()}
      </a>
    {/snippet}
  </PageHeader>

  {#if saveMut.error}
    <Banner variant="error" class="mt-4">{saveMut.error}</Banner>
  {/if}

  {#if settingsQuery.loading}
    <CardRowSkeleton count={4} />
  {:else if settingsQuery.error}
    <QueryErrorBanner
      message={settingsQuery.error}
      queryKey={keys.admin.instanceSettings()} />
  {:else if settings}
    <section class="mt-6 flex flex-col gap-3">
      <div>
        <h2
          class="font-display v2:font-sans v2:text-xl v2:font-semibold text-lg font-bold">
          {m.admin_settings_features()}
        </h2>
        <p class="text-dim text-sm">{m.admin_settings_features_hint()}</p>
      </div>
      <div
        class="card divide-border v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:divide-y-0 divide-y overflow-hidden">
        {#each FEATURES as feature (feature.key)}
          {@render toggleRow(feature.key, feature.label, feature.hint)}
        {/each}
      </div>
    </section>

    {#if !hosted}
      <section class="v2:mt-12 mt-8 flex flex-col gap-3">
        <div>
          <h2
            class="font-display v2:font-sans v2:text-xl v2:font-semibold text-lg font-bold">
            {m.admin_settings_identity()}
            {#if isFeatureNew("instance-identity")}<NewBadge />{/if}
          </h2>
          <p class="text-dim text-sm">{m.admin_settings_identity_hint()}</p>
        </div>
        <div
          class="card divide-border v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:divide-y-0 divide-y overflow-hidden">
          {@render textRows(IDENTITY_ROWS)}
          {@render toggleRow(
            "redirectVisitorsEnabled",
            m.admin_settings_redirect(),
            m.admin_settings_redirect_hint(),
          )}
        </div>
      </section>

      <section class="v2:mt-12 mt-8 flex flex-col gap-3">
        <div>
          <h2
            class="font-display v2:font-sans v2:text-xl v2:font-semibold text-lg font-bold">
            {m.admin_settings_legal()}
          </h2>
          <p class="text-dim text-sm">{m.admin_settings_legal_hint()}</p>
        </div>
        <div
          class="card divide-border v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:divide-y-0 divide-y overflow-hidden">
          {@render textRows(LEGAL_ROWS)}
        </div>
      </section>
    {/if}

    <section class="v2:mt-12 mt-8 flex flex-col gap-3">
      <div>
        <h2
          class="font-display v2:font-sans v2:text-xl v2:font-semibold text-lg font-bold">
          {m.common_domains()}
          {#if isFeatureNew("instance-domains")}<NewBadge />{/if}
        </h2>
        <p class="text-dim text-sm">{m.admin_settings_domains_hint()}</p>
      </div>
      <div
        class="card divide-border v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:divide-y-0 divide-y overflow-hidden">
        {#each DOMAIN_ROWS as { domain, hint } (domain)}
          {@const key = DOMAIN_SETTING[domain]}
          {@const missing = settings.missingEnv[key]}
          {@const isLast = offered.length === 1 && offered[0] === domain}
          <div class="v2:px-0 v2:py-3 flex items-start gap-4 p-4">
            <div class="min-w-0 flex-1">
              <p class="font-semibold">{DOMAINS[domain].label}</p>
              <p class="text-dim text-sm">{hint}</p>
              {#if accountsQuery.data}
                {@const count = accountsQuery.data[domain]}
                <p class="text-dim mt-1 text-xs">
                  {count === 1
                    ? m.admin_settings_domain_accounts_one({ count })
                    : m.admin_settings_domain_accounts_many({ count })}
                </p>
              {/if}
              {#if missing}
                <span class="text-warning mt-1 flex items-center gap-1 text-xs">
                  <Icon name="warning" class="h-3 w-3" />
                  {m.admin_settings_domain_missing_key({
                    env: missing.join(", "),
                  })}
                </span>
              {:else if isLast}
                <span class="text-dim mt-1 block text-xs">
                  {m.admin_settings_domain_last()}
                </span>
              {/if}
              {@render locked(key)}
            </div>
            <Switch
              label={DOMAINS[domain].label}
              checked={offered.includes(domain)}
              disabled={!!missing ||
                isLast ||
                !!settings.lockedBy[key] ||
                saveMut.loading}
              onChange={(value) => saveMut.mutate({ [key]: value })} />
          </div>
        {/each}
      </div>
    </section>

    <section class="v2:mt-12 mt-8 flex flex-col gap-3">
      <h2
        class="font-display v2:font-sans v2:text-xl v2:font-semibold text-lg font-bold">
        {m.admin_settings_public_api()}
      </h2>
      <div
        class="card divide-border v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:divide-y-0 divide-y overflow-hidden">
        {@render toggleRow(
          "publicApiEnabled",
          m.admin_settings_public_api_enabled(),
          m.admin_settings_public_api_enabled_hint(),
        )}
        {#each LIMITS as limit (limit.key)}
          <label class="v2:px-0 v2:py-3 flex items-start gap-4 p-4">
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{limit.label}</span>
              <span class="text-dim block text-sm">
                {m.admin_settings_rate_hint()}
              </span>
              {@render locked(limit.key)}
            </span>
            <input
              type="number"
              inputmode="numeric"
              class="input w-28 text-right tabular-nums"
              min={API_RATE_LIMIT_BOUNDS.min}
              max={API_RATE_LIMIT_BOUNDS.max}
              value={settings.values[limit.key]}
              disabled={!!settings.lockedBy[limit.key] || saveMut.loading}
              onchange={(e) => saveLimit(limit.key, e.currentTarget)} />
          </label>
        {/each}
      </div>
    </section>
  {/if}
</div>
