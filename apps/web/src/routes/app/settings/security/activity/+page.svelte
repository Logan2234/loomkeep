<script lang="ts">
  import LoadMoreButton from "#lib/ui/LoadMoreButton.svelte";

  import { getAccountSecurityEvents } from "#lib/api/client.js";
  import { createPagedQuery } from "#lib/api/infinite-query.svelte.js";
  import { keys } from "#lib/api/keys.js";
  import Banner from "#lib/ui/Banner.svelte";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import type { AccountSecurityEventDto } from "#lib/api/generated/contracts.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { DAY_SECTION_TITLE, daySection } from "#lib/ui/day-sections.js";
  import { formatDate, formatDateTime, formatTime } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import { type SecurityEventType } from "@loomkeep/shared/enums";
  import { deviceLabel } from "@loomkeep/shared/rules";
  import { activityDays } from "./activity-days";
  import SettingsSection from "../../components/SettingsSection.svelte";

  // USER_DELETED never reaches this page: the account it belongs to is gone.
  type ShownType = Exclude<SecurityEventType, "USER_DELETED">;

  const LABELS: Record<ShownType, string> = {
    USER_REGISTERED: m.settings_activity_event_user_registered(),
    EMAIL_CHANGED: m.settings_activity_event_email_changed(),
    PASSWORD_CHANGED: m.settings_activity_event_password_changed(),
    PASSWORD_RESET: m.settings_activity_event_password_reset(),
    LOGIN_FAILED: m.settings_activity_event_login_failed(),
    NEW_DEVICE_LOGIN: m.settings_activity_event_new_device_login(),
    MFA_TOTP_ENABLED: m.settings_activity_event_mfa_totp_enabled(),
    MFA_TOTP_DISABLED: m.settings_activity_event_mfa_totp_disabled(),
    MFA_EMAIL_ENABLED: m.settings_activity_event_mfa_email_enabled(),
    MFA_EMAIL_DISABLED: m.settings_activity_event_mfa_email_disabled(),
    MFA_WEBAUTHN_ADDED: m.settings_activity_event_mfa_webauthn_added(),
    MFA_WEBAUTHN_REMOVED: m.settings_activity_event_mfa_webauthn_removed(),
    MFA_WEBAUTHN_RENAMED: m.settings_activity_event_mfa_webauthn_renamed(),
    MFA_PASSWORDLESS_ENABLED:
      m.settings_activity_event_mfa_passwordless_enabled(),
    MFA_PASSWORDLESS_DISABLED:
      m.settings_activity_event_mfa_passwordless_disabled(),
    MFA_RECOVERY_CODES_REGENERATED:
      m.settings_activity_event_mfa_recovery_codes_regenerated(),
    MFA_RECOVERY_CODE_USED: m.settings_activity_event_mfa_recovery_code_used(),
    MFA_CHALLENGE_LOCKED: m.settings_activity_event_mfa_challenge_locked(),
    REAUTH_LOCKED: m.settings_activity_event_reauth_locked(),
    API_KEY_CREATED: m.settings_activity_event_api_key_created(),
    API_KEY_REVOKED: m.settings_activity_event_api_key_revoked(),
    API_KEY_LEAKED: m.settings_activity_event_api_key_leaked(),
    PASSWORD_RESET_LINK_ISSUED:
      m.settings_activity_event_password_reset_link_issued(),
  };

  // What might not have been the account owner stands out from their own
  // deliberate changes.
  const ALERTS: ReadonlySet<SecurityEventType> = new Set([
    "LOGIN_FAILED",
    "MFA_CHALLENGE_LOCKED",
    "REAUTH_LOCKED",
    "MFA_RECOVERY_CODE_USED",
    "API_KEY_LEAKED",
  ]);

  function iconFor(type: SecurityEventType): IconName {
    if (ALERTS.has(type)) return "warning";
    if (type === "NEW_DEVICE_LOGIN") return "monitor";
    if (type === "USER_REGISTERED") return "user";
    if (type === "EMAIL_CHANGED") return "mail";
    if (
      type === "PASSWORD_CHANGED" ||
      type === "PASSWORD_RESET" ||
      type === "API_KEY_CREATED" ||
      type === "API_KEY_REVOKED"
    )
      return "key";
    return "lock";
  }

  const eventsQuery = createPagedQuery(() => ({
    key: keys.securityEvents.all(),
    fetch: getAccountSecurityEvents,
  }));
  const events = $derived(eventsQuery.data);

  const deviceOf = (event: AccountSecurityEventDto) =>
    deviceLabel(event.userAgent, m.settings_sessions_device) ??
    m.settings_sessions_unknown_device();

  /** The parts of one line, the later ones in lower case. */
  const joinWords = (first: string, second: string | null) =>
    second ? `${first}, ${second[0].toLowerCase()}${second.slice(1)}` : first;

  function dayName(day: Date): string {
    const section = daySection(day.toISOString());
    if (section === "today" || section === "yesterday")
      return DAY_SECTION_TITLE[section]();
    return formatDate(day, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year:
        day.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    });
  }
</script>

{#snippet line(event: AccountSecurityEventDto)}
  {@const alert = ALERTS.has(event.type)}
  {@const signIn = event.type === "NEW_DEVICE_LOGIN"}
  <span class="setting-mark">
    <Icon
      name={iconFor(event.type)}
      class="h-5 w-5 shrink-0 {alert ? 'text-danger' : 'text-soft'}" />
  </span>
  <div class="min-w-0 flex-1">
    <p class="font-semibold {alert ? 'text-danger' : ''}">
      {signIn && event.userAgent
        ? m.settings_activity_login_from({ device: deviceOf(event) })
        : LABELS[event.type as ShownType]}
    </p>
    {#if event.detail}
      <p class="truncate text-sm">{event.detail}</p>
    {/if}
    <p class="text-dim text-sm">
      {joinWords(
        signIn
          ? m.settings_activity_at({ time: formatTime(event.createdAt) })
          : m.settings_activity_at_from({
              time: formatTime(event.createdAt),
              device: deviceOf(event),
            }),
        event.ip && m.settings_activity_address({ ip: event.ip }),
      )}
    </p>
  </div>
{/snippet}

<SettingsSection slug="security/activity">
  {#if eventsQuery.error}
    <Banner variant="error" class="mb-4">{eventsQuery.error}</Banner>
  {/if}

  {#if eventsQuery.loading}
    <CardRowSkeleton count={4} />
  {:else if events.length === 0}
    <EmptyState art="shield" title={m.settings_activity_empty_title()}>
      <p class="text-sm">{m.settings_activity_empty_body()}</p>
    </EmptyState>
  {:else}
    {#if isUiV2()}
      <div class="flex flex-col gap-7">
        {#each activityDays(events) as { day, rows } (day.getTime())}
          <section>
            <h2 class="setting-title mb-3 first-letter:uppercase">
              {dayName(day)}
            </h2>
            <ul class="setting-list">
              {#each rows as row (row.kind === "event" ? row.event.id : row.events[0].id)}
                {#if row.kind === "event"}
                  <li class="flex items-center gap-4 p-4">
                    {@render line(row.event)}
                  </li>
                {:else if row.events.length === 1}
                  <li class="flex items-center gap-4 p-4">
                    {@render line(row.events[0])}
                  </li>
                {:else}
                  <li class="p-0!">
                    <details class="group">
                      <summary
                        class="hover:bg-surface-2 flex cursor-pointer list-none items-center gap-4 rounded-[inherit] p-4 transition-colors [&::-webkit-details-marker]:hidden">
                        <span class="setting-mark">
                          <Icon name="warning" class="text-danger h-5 w-5" />
                        </span>
                        <span class="min-w-0 flex-1">
                          <span class="text-danger block font-semibold">
                            {m.settings_activity_failed_many({
                              count: row.events.length,
                            })}
                          </span>
                          <span class="text-dim block text-sm">
                            {m.settings_activity_failed_from({
                              device: deviceOf(row.events[0]),
                            })}
                          </span>
                        </span>
                        <Icon
                          name="chevron-down"
                          class="text-dim h-4.5 w-4.5 shrink-0 transition-[rotate] duration-200 group-open:rotate-180 motion-reduce:transition-none" />
                      </summary>
                      <ul class="text-dim pr-4 pb-3 pl-18 text-sm">
                        {#each row.events as refused (refused.id)}
                          <li class="py-1.5">
                            {joinWords(
                              m.settings_activity_at({
                                time: formatTime(refused.createdAt),
                              }),
                              refused.ip &&
                                m.settings_activity_address({ ip: refused.ip }),
                            )}
                          </li>
                        {/each}
                      </ul>
                    </details>
                  </li>
                {/if}
              {/each}
            </ul>
          </section>
        {/each}
      </div>
    {:else}
      <ul class="setting-list">
        {#each events as event (event.id)}
          {@const alert = ALERTS.has(event.type)}
          <li class="flex items-start gap-4 p-4">
            <span class="setting-mark">
              <Icon
                name={iconFor(event.type)}
                class="v2:mt-0 mt-0.5 h-5 w-5 shrink-0 {alert
                  ? 'text-danger'
                  : 'text-dim v2:text-soft'}" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="font-semibold {alert ? 'text-danger' : ''}">
                {LABELS[event.type as ShownType]}
              </p>
              {#if event.detail}
                <p class="text-fg truncate text-sm">{event.detail}</p>
              {/if}
              <p
                class="text-dim mt-0.5 flex flex-wrap items-center gap-x-2 text-sm">
                <time class="timecode" datetime={event.createdAt}>
                  {formatDateTime(event.createdAt)}
                </time>
                <span aria-hidden="true" class="bg-dim h-1 w-1 rounded-full"
                ></span>
                <span>
                  {deviceLabel(event.userAgent, m.settings_sessions_device) ??
                    m.settings_sessions_unknown_device()}
                </span>
                {#if event.ip}
                  <span aria-hidden="true" class="bg-dim h-1 w-1 rounded-full"
                  ></span>
                  <span class="font-mono text-xs">
                    {m.settings_activity_ip({ ip: event.ip })}
                  </span>
                {/if}
              </p>
            </div>
          </li>
        {/each}
      </ul>
    {/if}

    {#if eventsQuery.hasNextPage}
      <LoadMoreButton query={eventsQuery} class="btn btn-ghost mt-4 w-full" />
    {/if}
  {/if}
</SettingsSection>
