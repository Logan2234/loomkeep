<script lang="ts">
  import { isDomainOffered } from "#lib/work/domain-availability.js";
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
  import { getLastImportRun, getMfaStatus } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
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
  const lastRunQuery = createApiQuery(() => ({
    key: keys.import.lastRun(),
    fetch: getLastImportRun,
  }));
  const mfa = $derived(mfaQuery.data);
  const lastRun = $derived(lastRunQuery.data?.run ?? null);

  const mfaOn = $derived(hasMfa(mfa));
  const recoveryLow = $derived(recoveryCodesLow(mfa));

  const contentPreview = $derived.by(() => {
    if (!auth.user?.birthDate) return m.settings_preview_birthdate_missing();
    return auth.user.allowAdultContent
      ? m.settings_preview_adult_on()
      : m.settings_preview_adult_off();
  });

  const recovery = $derived.by(() => {
    if (!mfa) return "";
    return mfa.recoveryCodesRemaining > 1
      ? m.settings_health_recovery_many({ count: mfa.recoveryCodesRemaining })
      : m.settings_health_recovery_one({ count: mfa.recoveryCodesRemaining });
  });

  // Each section says its own state, under its name.
  const accountPreview = $derived.by(() => {
    if (!auth.user) return undefined;
    if (!auth.user.emailVerified) return m.settings_email_not_verified();
    return `${auth.user.username} · ${auth.user.email}`;
  });
  const mfaPreview = $derived(`${m.settings_health_mfa_on()} · ${recovery}`);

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
          count: auth.user.enabledDomains.filter(isDomainOffered).length,
          total: DOMAIN_IDS.filter(isDomainOffered).length,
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
    security: auth.user?.emailVerified === false,
    "two-factor-authentication": recoveryLow,
  });
</script>

<!-- lg:hidden on the wrapper rather than per-block: above lg this route has
     already handed over to the first section. -->
<div class="lg:hidden">
  {#if auth.user}
    <SettingsNav variant="list" {previews} {alerts} />
  {/if}
</div>
