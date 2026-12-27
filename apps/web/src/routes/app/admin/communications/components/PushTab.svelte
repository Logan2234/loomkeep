<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { toneClasses } from "#lib/ui/tone.js";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import { PUSH_LIMITS } from "@loomkeep/shared/contracts";
  import { fly } from "svelte/transition";

  import { page } from "$app/state";
  import {
    getAdminPushDevices,
    getAdminPushSummary,
    sendAdminBroadcastPush,
    sendAdminTestPush,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import KpiStrip from "#lib/stats/KpiStrip.svelte";
  import RankBars from "#lib/stats/RankBars.svelte";
  import SectionLabel from "#lib/stats/SectionLabel.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import UserSelector from "#lib/social/UserSelector.svelte";
  import { formatNumber } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import { type PushSampleKey, pushSampleOptions } from "./push-samples";

  const reduced = prefersReducedMotion();

  let email = $state(page.url.searchParams.get("email") ?? "");
  let pushTitle = $state("");
  let pushBody = $state("");
  // An alert's sample, or the custom title and message below.
  let pushType = $state<PushSampleKey | null>(null);
  let failingActions = $state(false);
  const typeOptions: {
    value: PushSampleKey | "";
    label: string;
    group?: string;
  }[] = [
    { value: "", label: m.admin_communications_push_custom() },
    ...pushSampleOptions(),
  ];

  const devicesQuery = createApiQuery(() => ({
    key: keys.admin.pushDevices(email),
    fetch: () => getAdminPushDevices(email),
    enabled: !!email,
  }));
  const devices = $derived(email ? (devicesQuery.data ?? null) : null);
  const devicesLoading = $derived(devicesQuery.loading);

  const sendPushMut = createApiMutation(() => ({
    mutate: () =>
      sendAdminTestPush(
        pushType
          ? { email, type: pushType, ...(failingActions && { failingActions }) }
          : {
              email,
              title: pushTitle.trim() || undefined,
              body: pushBody.trim() || undefined,
            },
      ),
    invalidates: invalidate.adminPush(email),
  }));

  function sendPush() {
    if (!email) return;
    sendPushMut.mutate();
  }

  const pushResult = $derived(sendPushMut.data ?? null);
  const pushSendError = $derived(sendPushMut.error);

  $effect(() => {
    // Starting a new attempt (or switching accounts) drops the last result.
    void email;
    sendPushMut.reset();
  });

  // One source for the summary and broadcast reach keeps both views aligned.
  const pushSummaryQuery = createApiQuery(() => ({
    key: keys.admin.pushSummary(),
    fetch: getAdminPushSummary,
  }));
  const pushSummary = $derived(pushSummaryQuery.data ?? null);

  const accountCount = $derived(pushSummary?.accounts ?? null);
  const deviceCount = $derived(pushSummary?.subscriptions ?? null);

  const pushKpis = $derived(
    pushSummary
      ? [
          {
            value: formatNumber(pushSummary.subscriptions),
            label: m.admin_communications_active_subscriptions(),
          },
          {
            value: formatNumber(pushSummary.accounts),
            label: m.admin_communications_subscribed_accounts(),
          },
        ]
      : [],
  );

  const userAgentBars = $derived(
    (pushSummary?.byUserAgent ?? []).map((u) => ({
      label: u.label,
      value: u.count,
    })),
  );

  let broadcastTitle = $state("");
  let broadcastBody = $state("");
  let showBroadcastConfirm = $state(false);
  let broadcastScheduled = $state(false);

  const broadcastMut = createApiMutation(() => ({
    mutate: (push: { title?: string; body?: string }) =>
      sendAdminBroadcastPush(push),
    invalidates: invalidate.adminPush(),
    onSuccess: () => (broadcastScheduled = false),
    onError: () => (broadcastScheduled = false),
  }));

  function openBroadcastConfirm() {
    broadcastMut.reset();
    showBroadcastConfirm = true;
  }

  // After the confirmation, an undo: a push can't be called back once sent.
  function confirmBroadcast() {
    const push = {
      title: broadcastTitle.trim() || undefined,
      body: broadcastBody.trim() || undefined,
    };
    showBroadcastConfirm = false;
    deferUndoable({
      message: m.admin_communications_broadcast_scheduled_toast(),
      hide: () => (broadcastScheduled = true),
      restore: () => (broadcastScheduled = false),
      commit: () => broadcastMut.mutate(push),
    });
  }

  const broadcastResult = $derived(broadcastMut.data ?? null);
  const broadcastError = $derived(broadcastMut.error);
</script>

{#if pushSummaryQuery.error}<QueryErrorBanner
    message={pushSummaryQuery.error}
    queryKey={keys.admin.pushSummary()} />{:else if pushSummaryQuery.loading}<div
    class="card mb-6 h-20 animate-pulse"
    aria-label={m.common_loading()}>
  </div>{/if}
{#if pushSummary}
  <div class="max-w-xl">
    <KpiStrip tiles={pushKpis} />
    {#if userAgentBars.length > 0}
      <div class="card mb-6 p-4">
        <!-- Active subscriptions only: a rejected one is deleted on send,
             so there is no dead/alive ratio to show against it. -->
        <SectionLabel
          label={m.admin_communications_devices_browser()}
          class="mb-3" />
        <RankBars items={userAgentBars} />
      </div>
    {/if}
  </div>
{/if}

<div class="max-w-xl">
  <section
    class="card v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:mb-14 v2:max-w-2xl mb-6 space-y-4 p-4 md:p-5">
    <h2
      class="font-display v2:font-sans v2:text-xl v2:font-semibold text-lg font-bold">
      {m.admin_communications_individual_test()}
    </h2>
    <div>
      <span class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
        {m.common_account()}
      </span>
      <UserSelector
        value={email || null}
        valueMode="email"
        label={m.admin_communications_choose_account()}
        searchPlaceholder={m.admin_user_search_placeholder()}
        onChange={(value) => (email = value ?? "")} />
    </div>

    <Combobox
      label={m.admin_communications_push_type()}
      searchable
      options={typeOptions}
      values={[pushType ?? ""]}
      onChange={(values) => {
        pushType =
          typeOptions.find((option) => option.value === values[0])?.value ||
          null;
        sendPushMut.reset();
      }} />

    {#if pushType}
      <p
        class="text-dim text-sm"
        in:fly={{ y: reduced ? 0 : -6, duration: reduced ? 0 : 200 }}>
        {m.admin_communications_push_sample_hint()}
      </p>
      <label class="flex items-center justify-between gap-3 text-sm">
        {m.admin_communications_push_failing_actions()}
        <input
          type="checkbox"
          name="failingActions"
          bind:checked={failingActions}
          class="accent-accent h-4 w-4 shrink-0" />
      </label>
    {:else}
      <div
        class="space-y-4"
        in:fly={{ y: reduced ? 0 : -6, duration: reduced ? 0 : 200 }}>
        <div>
          <label
            for="admin-push-title"
            class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
            {m.common_title()}
            {m.common_optional_parentheses()}
          </label>
          <input
            id="admin-push-title"
            type="text"
            name="pushTitle"
            bind:value={pushTitle}
            placeholder="Loomkeep (admin)"
            maxlength={PUSH_LIMITS.title}
            class="input text-sm" />
        </div>

        <div>
          <label
            for="admin-push-body"
            class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
            {m.admin_communications_optional_message()}
          </label>
          <textarea
            id="admin-push-body"
            name="pushBody"
            bind:value={pushBody}
            placeholder={m.admin_communications_test_placeholder()}
            maxlength={PUSH_LIMITS.body}
            rows="2"
            class="input resize-none text-sm"></textarea>
        </div>
      </div>
    {/if}

    {#if email && devicesQuery.error}<QueryErrorBanner
        message={devicesQuery.error}
        queryKey={keys.admin.pushDevices(email)} />
    {:else if email && devicesLoading}<p role="status" class="text-dim text-sm">
        {m.common_loading()}
      </p>
    {:else if !devicesLoading && devices && devices.length === 0}
      <Banner variant="warning">
        {m.admin_communications_no_devices_account()}
      </Banner>
    {:else if devices && devices.length > 0}
      <div>
        <p class="text-dim v2:text-sm mb-1.5 text-xs font-semibold">
          {devices.length === 1
            ? m.admin_subscribed_device_one({ count: devices.length })
            : m.admin_subscribed_device_many({ count: devices.length })}
        </p>
        <ul class="space-y-1">
          {#each devices as d (d.id)}
            <li
              class="border-border text-dim truncate rounded-lg border px-3 py-1.5 text-xs">
              {d.userAgent ?? m.settings_sessions_unknown_device()}
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    <button
      onclick={sendPush}
      disabled={!email || sendPushMut.loading}
      class="btn btn-primary">
      <BusyLabel
        busy={sendPushMut.loading}
        done={!sendPushMut.error}
        busyLabel={m.common_sending()}>
        {m.admin_communications_send_test()}
      </BusyLabel>
    </button>

    {#if pushSendError}
      <Banner variant="error">{pushSendError}</Banner>
    {:else if pushResult}
      {#if pushResult.subscriptionCount === 0}
        <Banner variant="warning">
          {m.admin_communications_nothing_sent()}
        </Banner>
      {:else}
        <div class="space-y-2">
          {#each pushResult.results as r, i (i)}
            <p
              class="rounded-lg border px-4 py-2 text-sm {toneClasses(
                r.ok ? 'success' : 'danger',
              )}">
              {r.userAgent ?? m.settings_sessions_unknown_device()} —
              {r.ok
                ? m.admin_communications_sent()
                : (r.error ?? m.admin_communications_failed())}
            </p>
          {/each}
        </div>
      {/if}
    {/if}
  </section>

  <section
    class="card border-accent/40 v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:max-w-2xl space-y-4 p-4 md:p-5">
    <div>
      <h2
        class="font-display v2:font-sans v2:text-xl v2:font-semibold text-lg font-bold">
        {m.admin_communications_broadcast()}
      </h2>
      <p class="text-dim mt-1 text-sm">
        {m.admin_communications_broadcast_description()}
        {#if accountCount !== null && deviceCount !== null}
          {m.admin_communications_current_reach()}
          <strong class="text-fg">{accountCount}</strong>
          {accountCount === 1
            ? m.admin_account_singular()
            : m.admin_accounts_plural()} /
          <strong class="text-fg">{deviceCount}</strong>
          {deviceCount === 1
            ? m.admin_device_singular()
            : m.admin_devices_plural()}.
        {/if}
      </p>
    </div>

    <div>
      <label
        for="admin-broadcast-title"
        class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
        {m.common_title()}
        {m.common_optional_parentheses()}
      </label>
      <input
        id="admin-broadcast-title"
        type="text"
        name="broadcastTitle"
        bind:value={broadcastTitle}
        placeholder="Loomkeep (admin)"
        maxlength={PUSH_LIMITS.title}
        class="input text-sm" />
    </div>

    <div>
      <label
        for="admin-broadcast-body"
        class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
        {m.admin_communications_optional_message()}
      </label>
      <textarea
        id="admin-broadcast-body"
        name="broadcastBody"
        bind:value={broadcastBody}
        placeholder={m.admin_communications_broadcast_placeholder()}
        maxlength={PUSH_LIMITS.body}
        rows="2"
        class="input resize-none text-sm"></textarea>
    </div>

    <button
      onclick={openBroadcastConfirm}
      disabled={!accountCount || broadcastScheduled || broadcastMut.loading}
      class="btn btn-primary">
      {m.admin_communications_broadcast_all()}
    </button>

    {#if broadcastError}
      <Banner variant="error">{broadcastError}</Banner>
    {:else if broadcastResult}
      <Banner variant={broadcastResult.failureCount === 0 ? "info" : "warning"}>
        {m.admin_broadcast_result({
          accounts: broadcastResult.accountCount,
          reached: broadcastResult.successCount,
          failed: broadcastResult.failureCount,
        })}
      </Banner>
    {/if}
  </section>
</div>

{#if showBroadcastConfirm}
  <ConfirmationModal
    title={m.admin_communications_confirm_broadcast()}
    icon="bell"
    message={m.admin_communications_broadcast_message({
      accounts: accountCount ?? 0,
      devices: deviceCount ?? 0,
    })}
    confirmLabel={m.admin_communications_confirm_send()}
    danger
    onConfirm={confirmBroadcast}
    onCancel={() => (showBroadcastConfirm = false)} />
{/if}
