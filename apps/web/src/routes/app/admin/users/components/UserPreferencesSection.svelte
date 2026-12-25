<script lang="ts">
  import { CADENCE_LABELS } from "#lib/constants/cadence-labels.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { DOMAIN_IDS, DOMAINS } from "#lib/constants/domains.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import {
    DATE_LONG_OPTIONS,
    formatDate,
    formatRegion,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    PROFILE_ACCESS_LABELS,
    REVIEW_VISIBILITY_LABELS,
  } from "../account-labels";
  import { PANEL, PANELS, panelTitle, row } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const preferences = $derived(detail.preferences);

  function languageName(locale: string): string {
    try {
      return (
        new Intl.DisplayNames([getLocale()], { type: "language" }).of(locale) ??
        locale
      );
    } catch {
      return locale;
    }
  }
</script>

<div class={PANELS}>
  <div class={PANEL}>
    {@render panelTitle(isUiV2() ? m.common_domains() : m.admin_user_domains())}
    {#if isUiV2()}
      <ul class="divide-border divide-y">
        {#each DOMAIN_IDS.filter((d) => !DOMAINS[d].comingSoon) as domain (domain)}
          {@const on = user.enabledDomains.includes(domain)}
          <li
            class="flex min-h-11.5 items-center gap-3 text-[0.95rem] {on
              ? ''
              : 'text-dim'}">
            <span style:color={on ? DOMAINS[domain].accent : undefined}>
              <Icon name={DOMAINS[domain].icon} class="h-4.5 w-4.5" />
            </span>
            <span class="flex-1 font-semibold">{DOMAINS[domain].label}</span>
            <span class={on ? "text-soft" : ""}>
              {on ? m.admin_user_domain_on() : m.admin_user_domain_off()}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="flex flex-wrap gap-2 px-4 py-3">
        {#each DOMAIN_IDS.filter((d) => !DOMAINS[d].comingSoon) as domain (domain)}
          {@const on = user.enabledDomains.includes(domain)}
          <span
            class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold {on
              ? 'border-border'
              : 'border-border text-dim line-through opacity-60'}">
            <span style:color={on ? DOMAINS[domain].accent : undefined}>
              <Icon name={DOMAINS[domain].icon} class="h-3.5 w-3.5" />
            </span>
            {DOMAINS[domain].label}
          </span>
        {/each}
      </div>
    {/if}
  </div>

  <div class={PANEL}>
    {@render panelTitle(m.admin_user_locale_region())}
    <dl class="divide-border divide-y">
      {@render row(m.common_language(), languageName(preferences.locale))}
      {@render row(m.common_timezone(), preferences.timezone)}
      {@render row(
        m.admin_user_watch_region(),
        preferences.watchRegion
          ? m.admin_user_watch_region_value({
              region: formatRegion(preferences.watchRegion),
              count: preferences.watchProviderCount,
            })
          : m.admin_user_not_given(),
        preferences.watchRegion ? "text-fg" : "text-dim",
      )}
    </dl>
  </div>

  <div class={PANEL}>
    {@render panelTitle(m.common_notifications())}
    <dl class="divide-border divide-y">
      {@render row(
        m.admin_user_digest_email(),
        CADENCE_LABELS[preferences.notifyEmail](),
      )}
      {@render row(
        m.admin_user_digest_push(),
        CADENCE_LABELS[preferences.notifyPush](),
      )}
      {#if isHostedInstance()}
        {@render row(
          m.common_newsletter(),
          preferences.newsletter
            ? preferences.newsletterOptInAt
              ? m.admin_user_newsletter_on({
                  date: formatDate(
                    preferences.newsletterOptInAt,
                    DATE_LONG_OPTIONS,
                  ),
                })
              : m.admin_user_on()
            : m.common_disabled(),
          preferences.newsletter ? "text-success" : "text-dim",
        )}
      {/if}
    </dl>
  </div>

  <div class={PANEL}>
    {@render panelTitle(m.common_privacy())}
    <dl class="divide-border divide-y">
      {@render row(
        m.admin_user_profile_access(),
        PROFILE_ACCESS_LABELS[preferences.profileAccess](),
      )}
      {@render row(
        m.admin_user_review_default(),
        REVIEW_VISIBILITY_LABELS[preferences.defaultReviewVisibility](),
      )}
      {@render row(
        m.admin_user_adult(),
        preferences.allowAdultContent
          ? m.admin_user_adult_shown()
          : m.admin_user_adult_hidden(),
      )}
    </dl>
  </div>
</div>
