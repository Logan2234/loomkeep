<script lang="ts">
  import type { Snippet } from "svelte";
  import { fade } from "svelte/transition";
  import type {
    AccountDataOverviewDto,
    ItemReachDto,
  } from "#lib/api/generated/contracts.js";
  import { getAccountDataOverview } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { m } from "#lib/paraglide/messages.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Banner from "#lib/ui/Banner.svelte";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { ACCOUNT_DELETION_GRACE_DAYS } from "@loomkeep/shared/contracts";
  import { type Domain, ProfileAccess } from "@loomkeep/shared/enums";
  import SettingsSection from "../../components/SettingsSection.svelte";
  import { groupByReach, type ReachGroup } from "./reach";

  const overviewQuery = createApiQuery(() => ({
    key: keys.account.dataOverview(),
    fetch: getAccountDataOverview,
  }));
  const overview = $derived(overviewQuery.data);

  const shownDomains = $derived<Domain[]>(auth.user?.enabledDomains ?? []);
  const reduced = prefersReducedMotion();
  const v2 = isUiV2();

  function domainNames(group: ReachGroup): string {
    return group.domains.map((domain) => DOMAINS[domain].label).join(", ");
  }

  function shareAnswer(data: AccountDataOverviewDto): string {
    if (!appConfig.socialEnabled) return m.settings_data_overview_q1_off();
    if (data.profileAccess === ProfileAccess.GHOST)
      return m.settings_data_overview_q1_ghost();
    if (data.profileAccess === ProfileAccess.PRIVATE)
      return m.settings_data_overview_q1_private();
    return m.settings_data_overview_q1_public();
  }
</script>

{#snippet seen(visible: boolean)}
  {#if visible}
    <span class="text-success font-semibold">
      ✓<span class="sr-only">{m.settings_data_overview_sees()}</span>
    </span>
  {:else}
    <span class="text-dim">
      {v2 ? m.common_no().toLowerCase() : "—"}<span class="sr-only">
        {m.settings_data_overview_not_seen()}
      </span>
    </span>
  {/if}
{/snippet}

{#snippet itemShare(reached: number, total: number)}
  {#if total === 0}
    <span class="timecode text-dim text-sm">0</span>
  {:else}
    <span class="timecode text-sm whitespace-nowrap">
      {m.settings_data_overview_reached({
        reached: formatNumber(reached),
        total: formatNumber(total),
      })}
    </span>
  {/if}
{/snippet}

{#snippet row(
  label: string,
  hint: string | null,
  count: number | null,
  members: Snippet,
  friends: Snippet,
)}
  <tr>
    <th scope="row" class="py-3 pr-3 text-left font-normal">
      <span class="block font-semibold">{label}</span>
      {#if hint}<span class="text-dim block text-sm">{hint}</span>{/if}
      {#if count !== null}
        <span class="timecode text-micro block md:hidden">
          {formatNumber(count)}
        </span>
      {/if}
    </th>
    <td class="px-2 py-3 text-center">{@render members()}</td>
    <td class="px-2 py-3 text-center">{@render friends()}</td>
    <td class="timecode hidden py-3 pl-3 text-right text-sm md:table-cell">
      {count === null ? "" : formatNumber(count)}
    </td>
  </tr>
{/snippet}

{#snippet question(n: number, title: string, answer: string)}
  <header class="flex items-baseline gap-3">
    <span
      class="bg-accent text-accent-fg v2:hidden inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-sm font-bold"
      aria-hidden="true">
      {n}
    </span>
    <h2 class="font-display v2:text-xl text-lg font-bold text-balance">
      {title}
    </h2>
  </header>
  <p class="text-dim v2:mt-1 v2:text-soft mt-2 max-w-2xl">{answer}</p>
{/snippet}

{#snippet countRow(label: string, count: number)}
  <li class="v2:px-0 v2:py-2 flex items-center justify-between gap-3 px-4 py-3">
    <span>{label}</span>
    <span class="timecode text-sm">{formatNumber(count)}</span>
  </li>
{/snippet}

{#snippet keepRow(when: string, what: string, hint?: string)}
  <li
    class="v2:px-0 v2:py-2 grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 px-4 py-3">
    <span
      class="timecode text-accent v2:text-fg v2:text-base text-sm font-bold">
      {when}
    </span>
    <span>
      {what}
      {#if hint}<span class="text-dim block text-sm">{hint}</span>{/if}
    </span>
  </li>
{/snippet}

<SettingsSection slug="export/what-we-know">
  {#if overviewQuery.error}
    <Banner variant="error" class="mb-4">{overviewQuery.error}</Banner>
  {/if}

  {#if overviewQuery.loading}
    <CardRowSkeleton count={5} />
  {:else if overview}
    {@const shared = overview.shared}
    {@const library = groupByReach(shared.library, shownDomains)}
    {@const activity = groupByReach(shared.activity, shownDomains)}
    <div class="space-y-10" in:fade={{ duration: reduced ? 0 : 200 }}>
      <section aria-labelledby="q1">
        <div id="q1">
          {@render question(
            1,
            m.settings_data_overview_q1_title(),
            shareAnswer(overview),
          )}
        </div>

        {#if appConfig.socialEnabled}
          <div
            class="inset-card v2:rounded-none v2:border-0 v2:bg-transparent v2:px-0 mt-4 overflow-x-auto px-4">
            <table class="w-full text-sm md:text-base">
              <thead>
                <tr class="border-border v2:border-b-0 v2:text-dim border-b">
                  <th scope="col" class="text-dim py-2 pr-3 text-left text-sm">
                    <span class="v2:sr-only">
                      {m.settings_data_overview_col_data()}
                    </span>
                  </th>
                  <th scope="col" class="px-2 py-2 text-center text-sm">
                    {m.settings_data_overview_col_members()}
                  </th>
                  <th scope="col" class="px-2 py-2 text-center text-sm">
                    {m.common_friends()}
                  </th>
                  <th scope="col" class="hidden md:table-cell">
                    <span class="sr-only">
                      {m.settings_data_overview_col_count()}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-border divide-y">
                {#snippet profileCell(reach: string)}
                  {#if reach === "IDENTITY"}
                    <span class="text-sm">
                      {m.settings_data_overview_identity_only()}
                    </span>
                  {:else}
                    {@render seen(reach === "FULL")}
                  {/if}
                {/snippet}
                {#snippet profileMembers()}{@render profileCell(
                    shared.profile.members,
                  )}{/snippet}
                {#snippet profileFriends()}{@render profileCell(
                    shared.profile.friends,
                  )}{/snippet}
                {@render row(
                  m.settings_data_overview_row_profile(),
                  m.settings_data_overview_row_profile_hint(),
                  null,
                  profileMembers,
                  profileFriends,
                )}

                {#each library as group (group.domains.join())}
                  {#snippet members()}{@render seen(group.members)}{/snippet}
                  {#snippet friends()}{@render seen(group.friends)}{/snippet}
                  {@render row(
                    v2 && library.length === 1
                      ? m.common_library()
                      : m.settings_data_overview_row_library({
                          domains: domainNames(group),
                        }),
                    m.settings_data_overview_row_library_hint(),
                    group.count,
                    members,
                    friends,
                  )}
                {/each}

                {#each activity as group (group.domains.join())}
                  {#snippet members()}{@render seen(group.members)}{/snippet}
                  {#snippet friends()}{@render seen(group.friends)}{/snippet}
                  {@render row(
                    v2 && activity.length === 1
                      ? m.common_activity()
                      : m.settings_data_overview_row_activity({
                          domains: domainNames(group),
                        }),
                    m.settings_data_overview_row_activity_hint(),
                    group.count,
                    members,
                    friends,
                  )}
                {/each}

                {#snippet items(reach: ItemReachDto, audience: "m" | "f")}
                  {@render itemShare(
                    audience === "m" ? reach.members : reach.friends,
                    reach.total,
                  )}
                {/snippet}
                {#snippet reviewsMembers()}{@render items(
                    shared.reviews,
                    "m",
                  )}{/snippet}
                {#snippet reviewsFriends()}{@render items(
                    shared.reviews,
                    "f",
                  )}{/snippet}
                {@render row(
                  m.settings_data_overview_row_reviews(),
                  shared.pseudonymous
                    ? m.settings_data_overview_pseudonym_hint()
                    : null,
                  shared.reviews.total,
                  reviewsMembers,
                  reviewsFriends,
                )}
                {#snippet listsMembers()}{@render items(
                    shared.lists,
                    "m",
                  )}{/snippet}
                {#snippet listsFriends()}{@render items(
                    shared.lists,
                    "f",
                  )}{/snippet}
                {@render row(
                  m.common_lists(),
                  null,
                  shared.lists.total,
                  listsMembers,
                  listsFriends,
                )}

                {#snippet always()}{@render seen(true)}{/snippet}
                {@render row(
                  m.common_comments(),
                  shared.pseudonymous
                    ? m.settings_data_overview_pseudonym_hint()
                    : m.settings_data_overview_row_comments_hint(),
                  shared.comments,
                  always,
                  always,
                )}

                {#snippet connectionsMembers()}{@render seen(
                    shared.connectionsMembers,
                  )}{/snippet}
                {#snippet connectionsFriends()}{@render seen(
                    shared.connectionsFriends,
                  )}{/snippet}
                {@render row(
                  m.settings_data_overview_row_connections(),
                  null,
                  shared.connections,
                  connectionsMembers,
                  connectionsFriends,
                )}

                {#snippet never()}{@render seen(false)}{/snippet}
                {#if appConfig.chatEnabled && v2}
                  {@render row(
                    m.settings_data_overview_row_messages(),
                    m.settings_data_overview_messages_hint(),
                    shared.messages,
                    never,
                    never,
                  )}
                {:else if appConfig.chatEnabled}
                  <tr>
                    <th scope="row" class="py-3 pr-3 text-left font-normal">
                      <span class="block font-semibold">
                        {m.settings_data_overview_row_messages()}
                      </span>
                      <span class="timecode text-micro block md:hidden">
                        {formatNumber(shared.messages)}
                      </span>
                    </th>
                    <td colspan="2" class="px-2 py-3 text-center text-sm">
                      {m.settings_data_overview_row_messages_reach()}
                    </td>
                    <td
                      class="timecode hidden py-3 pl-3 text-right text-sm md:table-cell">
                      {formatNumber(shared.messages)}
                    </td>
                  </tr>
                {/if}
              </tbody>
            </table>
          </div>
          <p class="text-dim text-micro mt-2">
            {m.settings_data_overview_legend()}
          </p>
        {/if}
      </section>

      <section aria-labelledby="q2">
        <div id="q2">
          {@render question(
            2,
            m.settings_data_overview_q2_title(),
            m.settings_data_overview_q2_answer(),
          )}
        </div>
        <ul class="setting-list mt-4">
          {@render countRow(
            m.settings_data_overview_private_sessions(),
            overview.private.sessions,
          )}
          {@render countRow(
            m.settings_data_overview_private_notes(),
            overview.private.notes,
          )}
          {@render countRow(
            m.settings_data_overview_private_ownership(),
            overview.private.ownership,
          )}
          {@render countRow(
            m.settings_data_overview_private_goals(),
            overview.private.goalsAndViews,
          )}
          {@render countRow(
            m.common_notifications(),
            overview.private.notifications,
          )}
          {@render countRow(
            m.settings_data_overview_private_security(),
            overview.private.security,
          )}
        </ul>
      </section>

      <section aria-labelledby="q3">
        <div id="q3">
          {@render question(
            3,
            m.settings_data_overview_q3_title(),
            m.settings_data_overview_q3_answer(),
          )}
        </div>
        <div class="mt-4 grid gap-3 md:grid-cols-2">
          <div class="inset-card v2:border-0 v2:bg-transparent v2:p-0 p-4">
            <h3 class="font-semibold">
              {m.settings_data_overview_admin_sees()}
            </h3>
            <ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>{m.settings_data_overview_admin_account()}</li>
              <li>{m.settings_data_overview_admin_sessions()}</li>
              <li>{m.settings_data_overview_admin_content()}</li>
              <li>{m.settings_data_overview_admin_social()}</li>
              <li>{m.settings_data_overview_admin_export()}</li>
            </ul>
          </div>
          <div class="inset-card v2:border-0 v2:bg-transparent v2:p-0 p-4">
            <h3 class="font-semibold">
              {m.settings_data_overview_admin_not_sees()}
            </h3>
            <ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>{m.settings_data_overview_admin_password()}</li>
              {#if appConfig.chatEnabled}
                <li>{m.settings_data_overview_admin_messages()}</li>
              {/if}
            </ul>
          </div>
        </div>
        {#if appConfig.chatEnabled}
          <Banner variant="warning" class="mt-3">
            {m.settings_data_overview_messages_warning()}
          </Banner>
        {/if}
      </section>

      <section aria-labelledby="q4">
        <div id="q4">
          {@render question(
            4,
            m.settings_data_overview_q4_title(),
            m.settings_data_overview_q4_answer(),
          )}
        </div>
        <ul class="setting-list mt-4">
          {@render keepRow(
            m.settings_data_overview_keep_account_when(),
            m.settings_data_overview_keep_account(),
            m.settings_data_overview_keep_account_hint(),
          )}
          {@render keepRow(
            m.settings_data_overview_keep_notifications_when(),
            m.settings_data_overview_keep_notifications(),
          )}
          {@render keepRow(
            m.settings_data_overview_keep_security_when(),
            m.settings_data_overview_keep_security(),
            m.settings_data_overview_keep_security_hint(),
          )}
          {@render keepRow(
            m.settings_data_overview_keep_api_keys_when(),
            m.settings_data_overview_keep_api_keys(),
          )}
          {#if overview.inactiveAccountDeletion}
            {@render keepRow(
              m.settings_data_overview_keep_inactive_when(),
              m.settings_data_overview_keep_inactive(),
              m.settings_data_overview_keep_inactive_hint(),
            )}
          {/if}
          {#if isHostedInstance()}
            {@render keepRow(
              m.settings_data_overview_keep_backups_when(),
              m.settings_data_overview_keep_backups(),
              m.settings_data_overview_keep_backups_hint(),
            )}
          {/if}
        </ul>
      </section>

      <section aria-labelledby="q5">
        <div id="q5">
          {@render question(
            5,
            m.settings_data_overview_q5_title(),
            m.settings_data_overview_q5_answer({
              days: ACCOUNT_DELETION_GRACE_DAYS,
            }),
          )}
        </div>
        <div
          class="v2:gap-x-7 v2:gap-y-8 mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div
            class="inset-card border-danger v2:rounded-none v2:border-x-0 v2:border-t-2 v2:border-b-0 v2:bg-transparent v2:p-0 v2:pt-3 border-t-4 p-4">
            <h3 class="font-semibold">
              {m.settings_data_overview_fate_deleted()}
            </h3>
            <p class="text-dim text-micro">
              {m.settings_data_overview_fate_deleted_hint()}
            </p>
            <ul class="mt-2 space-y-1 text-sm">
              <li>{m.settings_data_overview_fate_deleted_library()}</li>
              <li>{m.settings_data_overview_fate_deleted_lists()}</li>
              <li>{m.settings_data_overview_fate_deleted_activity()}</li>
              <li>{m.settings_data_overview_fate_deleted_settings()}</li>
              {#if appConfig.chatEnabled}
                <li>{m.settings_data_overview_fate_deleted_messages()}</li>
              {/if}
            </ul>
          </div>
          <div
            class="inset-card border-warning v2:rounded-none v2:border-x-0 v2:border-t-2 v2:border-b-0 v2:bg-transparent v2:p-0 v2:pt-3 border-t-4 p-4">
            <h3 class="font-semibold">
              {m.settings_data_overview_fate_anonymized()}
            </h3>
            <p class="text-dim text-micro">
              {m.settings_data_overview_fate_anonymized_hint()}
            </p>
            <ul class="mt-2 space-y-1 text-sm">
              <li class="flex justify-between gap-2">
                {m.settings_data_overview_row_reviews()}
                <span class="timecode">
                  {formatNumber(overview.leaving.reviews)}
                </span>
              </li>
              <li class="flex justify-between gap-2">
                {m.common_comments()}
                <span class="timecode">
                  {formatNumber(overview.leaving.comments)}
                </span>
              </li>
              <li class="flex justify-between gap-2">
                {m.settings_data_overview_fate_anonymized_items()}
                <span class="timecode">
                  {formatNumber(overview.leaving.listItemsAdded)}
                </span>
              </li>
            </ul>
          </div>
          <div
            class="inset-card border-success v2:rounded-none v2:border-x-0 v2:border-t-2 v2:border-b-0 v2:bg-transparent v2:p-0 v2:pt-3 border-t-4 p-4">
            <h3 class="font-semibold">
              {m.settings_data_overview_fate_transferred()}
            </h3>
            <p class="text-dim text-micro">
              {m.settings_data_overview_fate_transferred_hint()}
            </p>
            <ul class="mt-2 space-y-1 text-sm">
              <li class="flex justify-between gap-2">
                {m.settings_data_overview_fate_transferred_lists()}
                <span class="timecode">
                  {formatNumber(overview.leaving.transferredLists)}
                </span>
              </li>
            </ul>
          </div>
          <div
            class="inset-card border-accent v2:rounded-none v2:border-x-0 v2:border-t-2 v2:border-b-0 v2:bg-transparent v2:p-0 v2:pt-3 border-t-4 p-4">
            <h3 class="font-semibold">
              {m.settings_data_overview_fate_kept()}
            </h3>
            <p class="text-dim text-micro">
              {m.settings_data_overview_fate_kept_hint()}
            </p>
            <ul class="mt-2 space-y-1 text-sm">
              <li>{m.settings_data_overview_fate_kept_security()}</li>
              <li>{m.settings_data_overview_fate_kept_moderation()}</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  {/if}
</SettingsSection>
