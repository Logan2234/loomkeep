<script lang="ts">
  import { hasMfa, recoveryCodesLow } from "#lib/auth/mfa-status.js";
  import { CADENCE_LABELS } from "#lib/constants/cadence-labels.js";
  import { MediaQuery } from "svelte/reactivity";

  import { DESKTOP_QUERY } from "#lib/constants/media-queries.js";

  // The settings index. On a phone it is the whole navigation: account
  // health first, then the five groups with each section's current value
  // under its name. On a desktop the rail already shows that list, so the
  // index hands over to the first section instead of repeating itself.
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import {
    getLastImportRun,
    getMfaStatus,
    getSessions,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { DOMAIN_IDS } from "#lib/constants/domains.js";
  import { IMPORTS_DEFINITION } from "#lib/constants/import-sources.js";
  import { languageName } from "#lib/shell/locales.js";
  import { m } from "#lib/paraglide/messages.js";
  import { theme } from "#lib/ui/theme.svelte.js";
  import SettingsNav from "./components/SettingsNav.svelte";
  import { LEGACY_HASH_ROUTES, sectionHref } from "./nav";

  // Links already out in inboxes and push payloads still point at
  // /app/settings#communications — resolve them to the route that replaced
  // the anchor rather than dropping the user on the index.
  $effect(() => {
    const target = LEGACY_HASH_ROUTES[page.url.hash.slice(1)];
    if (target) void goto(target, { replace: true });
  });

  const desktop = new MediaQuery(DESKTOP_QUERY);
  $effect(() => {
    if (
      browser &&
      !page.url.hash &&
      desktop.current &&
      page.url.pathname === "/app/settings"
    ) {
      void goto(sectionHref("security"), { replace: true });
    }
  });

  const mfaQuery = createApiQuery(() => ({
    key: keys.mfa.status(),
    fetch: getMfaStatus,
  }));
  const sessionsQuery = createApiQuery(() => ({
    key: keys.sessions.all(),
    fetch: getSessions,
  }));
  const lastRunQuery = createApiQuery(() => ({
    key: keys.import.lastRun(),
    fetch: getLastImportRun,
  }));
  const mfa = $derived(mfaQuery.data);
  const sessionCount = $derived(sessionsQuery.data?.length ?? 0);
  const lastRun = $derived(lastRunQuery.data?.run ?? null);

  const mfaOn = $derived(hasMfa(mfa));
  const recoveryLow = $derived(recoveryCodesLow(mfa));

  const contentPreview = $derived.by(() => {
    if (!auth.user?.birthDate) return m.settings_preview_birthdate_missing();
    return auth.user.allowAdultContent
      ? m.settings_preview_adult_on()
      : m.settings_preview_adult_off();
  });

  const v2 = isUiV2();

  const recovery = $derived.by(() => {
    if (!mfa) return "";
    return mfa.recoveryCodesRemaining > 1
      ? m.settings_health_recovery_many({ count: mfa.recoveryCodesRemaining })
      : m.settings_health_recovery_one({ count: mfa.recoveryCodesRemaining });
  });

  // The V2 has no row of account health above the list: each section says
  // its own, under its name.
  const accountPreview = $derived.by(() => {
    if (!auth.user) return undefined;
    if (v2 && !auth.user.emailVerified) return m.settings_email_not_verified();
    return `${auth.user.username} · ${auth.user.email}`;
  });
  const mfaPreview = $derived(
    v2
      ? `${m.settings_health_mfa_on()} · ${recovery}`
      : m.settings_health_mfa_on(),
  );

  const importPreview = $derived.by(() => {
    if (!lastRun) return m.settings_preview_no_import();
    const source = IMPORTS_DEFINITION[lastRun.sourceId]?.label;
    return lastRun.status === "SUCCESS"
      ? m.settings_import_last_run_title({ source: source ?? lastRun.sourceId })
      : m.settings_import_last_run_failed({
          source: source ?? lastRun.sourceId,
        });
  });

  const previews = $derived({
    security: accountPreview,
    "two-factor-authentication": mfa
      ? mfaOn
        ? mfaPreview
        : m.settings_preview_mfa_off()
      : undefined,
    content: contentPreview,
    appearance: auth.user
      ? `${theme.choice === "system" ? m.common_system() : theme.mode === "dark" ? m.common_theme_dark() : m.common_theme_light()} · ${languageName(auth.user.locale)}`
      : undefined,
    domains: auth.user
      ? m.settings_preview_domains({
          count: auth.user.enabledDomains.length,
          total: DOMAIN_IDS.length,
        })
      : undefined,
    communications: auth.user
      ? CADENCE_LABELS[auth.user.notifyEmail]()
      : undefined,
    import: importPreview,
    export: m.settings_preview_export(),
    help: m.settings_preview_help(),
    support: m.settings_preview_support(),
    "data-sources": m.settings_preview_datasources(),
  });

  const alerts = $derived({
    security: v2 && auth.user?.emailVerified === false,
    "two-factor-authentication": recoveryLow,
  });
</script>

<!-- lg:hidden on the wrapper rather than per-block: above lg this route has
     already handed over to the first section. -->
<div class="lg:hidden">
  {#if !v2}
    <PageHeader
      icon="gear"
      back="/app/profile"
      backInHistory
      title={m.common_settings()}
      class="mb-6" />
  {/if}

  {#if auth.user && !v2}
    <div class="mb-6 flex flex-wrap gap-2">
      <span
        class="border-border flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold">
        <span
          class="h-1.5 w-1.5 rounded-full {auth.user.emailVerified
            ? 'bg-success'
            : 'bg-warning'}"
          aria-hidden="true"></span>
        {auth.user.emailVerified
          ? m.settings_email_verified()
          : m.settings_email_not_verified()}
      </span>

      {#if mfa}
        <span
          class="border-border flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold">
          <span
            class="h-1.5 w-1.5 rounded-full {mfaOn ? 'bg-success' : 'bg-dim'}"
            aria-hidden="true"></span>
          {mfaOn ? m.settings_health_mfa_on() : m.settings_health_mfa_off()}
        </span>

        {#if mfaOn}
          <span
            class="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold {recoveryLow
              ? 'border-warning text-warning'
              : 'border-border'}">
            <span
              class="h-1.5 w-1.5 rounded-full {recoveryLow
                ? 'bg-warning'
                : 'bg-success'}"
              aria-hidden="true"></span>
            {recovery}
          </span>
        {/if}
      {/if}

      {#if sessionsQuery.data}
        <a
          href={sectionHref("security/devices")}
          class="border-border hover:border-accent flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors">
          <Icon name="monitor" class="text-dim h-3.5 w-3.5" />
          {sessionCount > 1
            ? m.settings_health_sessions_many({ count: sessionCount })
            : m.settings_health_sessions_one({ count: sessionCount })}
        </a>
      {/if}
    </div>
  {/if}

  {#if auth.user}
    <SettingsNav variant="list" {previews} {alerts} />
  {/if}
</div>
