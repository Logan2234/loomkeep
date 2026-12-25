<script lang="ts">
  import { CADENCE_LABELS } from "#lib/constants/cadence-labels.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { DOMAIN_IDS, DOMAINS } from "#lib/constants/domains.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { formatDate, formatRegion } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import {
    PROFILE_ACCESS_LABELS,
    REVIEW_VISIBILITY_LABELS,
  } from "../account-labels";
  import { row, panelTitle } from "./account-snippets.svelte";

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

<div class="grid gap-3 md:grid-cols-2">
  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_user_domains())}
    <div class="flex flex-wrap gap-2 px-4 py-3">
      {#each DOMAIN_IDS.filter((d) => !DOMAINS[d].comingSoon) as domain (domain)}
        {@const on = user.enabledDomains.includes(domain)}
        <span
          class="v2:border-0 v2:bg-surface-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold {on
            ? 'border-border'
            : 'border-border text-dim v2:opacity-100 line-through opacity-60'}">
          <span style:color={on ? DOMAINS[domain].accent : undefined}>
            <Icon name={DOMAINS[domain].icon} class="h-3.5 w-3.5" />
          </span>
          {DOMAINS[domain].label}
        </span>
      {/each}
    </div>
  </div>

  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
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

  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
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
                  date: formatDate(preferences.newsletterOptInAt),
                })
              : m.admin_user_on()
            : m.common_disabled(),
          preferences.newsletter ? "text-success" : "text-dim",
        )}
      {/if}
    </dl>
  </div>

  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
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
