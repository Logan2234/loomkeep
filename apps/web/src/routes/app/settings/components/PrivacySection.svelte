<script lang="ts">
  import type {
    VisibilitySettingItem,
    VisibilitySettingsDto,
  } from "#lib/api/generated/contracts.js";
  import { orderedDomains } from "#lib/work/domain-availability.js";

  import { page } from "$app/state";
  import SettingsLinkRow from "./SettingsLinkRow.svelte";
  import { sectionHref } from "../nav";
  import {
    getGhostSwitchImpact,
    getPrivacySettings,
    updateMe,
    updatePrivacySettings,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import CardRowSkeleton from "#lib/ui/CardRowSkeleton.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import GhostSwitchModal from "#lib/profile/GhostSwitchModal.svelte";
  import { profilePreviewHref } from "#lib/profile/profile-preview.js";
  import Modal from "#lib/ui/Modal.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import Switch from "#lib/ui/Switch.svelte";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import {
    ACCESS,
    ACCESS_OPTIONS,
    AUDIENCES,
    commonAudience,
    FACETS,
    MODE_MATRIX,
  } from "#lib/social/privacy-options.js";
  import {
    Domain,
    type ListVisibility,
    ProfileAccess,
    type ProfilePreviewAudience,
    type ReviewVisibility,
    VisibilityAudience,
    VisibilityFacet,
  } from "@loomkeep/shared/enums";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { flashAnchor } from "#lib/shell/flash-anchor.js";
  import PrivacyModesModal from "./PrivacyModesModal.svelte";
  import SettingRow from "./SettingRow.svelte";

  const PREVIEW_LABEL: Record<ProfilePreviewAudience, () => string> = {
    STRANGER: m.profile_preview_stranger,
    FRIEND: m.profile_preview_friend,
  };

  let showModesModal = $state(false);
  let confirmingGhost = $state(false);

  const queryClient = useQueryClient();
  const settingsKey = keys.privacy.settings();

  const v2 = isUiV2();

  const settingsQuery = createApiQuery(() => ({
    key: settingsKey,
    fetch: getPrivacySettings,
    errorToast: true,
  }));
  const settings = $derived(settingsQuery.data);

  function patchSettings(updated: VisibilitySettingsDto) {
    queryClient.setQueryData(settingsKey, updated);
  }

  const audienceOf = (
    domain: Domain,
    facet: VisibilityFacet,
  ): VisibilityAudience =>
    settings?.settings.find((s) => s.domain === domain && s.facet === facet)
      ?.audience ?? VisibilityAudience.FRIENDS;

  const accessMut = createApiMutation(() => ({
    mutate: (access: ProfileAccess) =>
      updatePrivacySettings({ profileAccess: access }),
    onSuccess: patchSettings,
    errorToast: true,
  }));

  const discoverableMut = createApiMutation(() => ({
    mutate: (discoverable: boolean) => updatePrivacySettings({ discoverable }),
    onSuccess: patchSettings,
    errorToast: true,
  }));

  // Consequential + immediate (followers removed, lists downgraded) — show
  // live counts and require confirmation before applying the GHOST switch.
  const ghostImpactMut = createApiMutation(() => ({
    mutate: () => getGhostSwitchImpact(),
    onSuccess: () => (confirmingGhost = true),
    errorToast: true,
  }));
  const ghostImpact = $derived(ghostImpactMut.data);

  function setAccess(access: ProfileAccess) {
    if (!settings || settings.profileAccess === access) return;
    if (access === ProfileAccess.GHOST) {
      ghostImpactMut.mutate();
      return;
    }
    accessMut.mutate(access);
  }

  const ghostSwitchMut = createApiMutation(() => ({
    mutate: () => updatePrivacySettings({ profileAccess: ProfileAccess.GHOST }),
    onSuccess: (updated) => {
      patchSettings(updated);
      confirmingGhost = false;
    },
    errorToast: true,
  }));

  function confirmGhostSwitch() {
    ghostSwitchMut.mutate();
  }

  const audienceMut = createApiMutation(() => ({
    mutate: (changes: VisibilitySettingItem[]) =>
      updatePrivacySettings({ settings: changes }),
    onSuccess: patchSettings,
    errorToast: true,
  }));

  function setAudience(
    domain: Domain,
    facet: VisibilityFacet,
    audience: VisibilityAudience,
  ) {
    if (!settings) return;
    audienceMut.mutate([{ domain, facet, audience }]);
  }

  function setAudienceEverywhere(
    facet: VisibilityFacet,
    audience: VisibilityAudience,
  ) {
    if (!settings) return;
    audienceMut.mutate(
      visibleDomainIds.map((domain) => ({ domain, facet, audience })),
    );
  }

  const reviewVisibilityMut = createApiMutation(() => ({
    mutate: (v: ReviewVisibility) => updateMe({ defaultReviewVisibility: v }),
    errorToast: true,
  }));

  function setDefaultReviewVisibility(v: ReviewVisibility) {
    if (auth.user?.defaultReviewVisibility === v) return;
    reviewVisibilityMut.mutate(v);
  }

  const listVisibilityMut = createApiMutation(() => ({
    mutate: (v: ListVisibility) => updateMe({ defaultListVisibility: v }),
    errorToast: true,
  }));

  function setDefaultListVisibility(v: ListVisibility) {
    if (auth.user?.defaultListVisibility === v) return;
    listVisibilityMut.mutate(v);
  }

  const hideProgressionMut = createApiMutation(() => ({
    mutate: (hideProgression: boolean) => updateMe({ hideProgression }),
    errorToast: true,
  }));

  function toggleHideProgression() {
    if (!auth.user) return;
    hideProgressionMut.mutate(!auth.user.hideProgression);
  }

  const chatPresenceMut = createApiMutation(() => ({
    mutate: (chatShowPresence: boolean) => updateMe({ chatShowPresence }),
    errorToast: true,
  }));

  const chatReadReceiptsMut = createApiMutation(() => ({
    mutate: (chatShowReadReceipts: boolean) =>
      updateMe({ chatShowReadReceipts }),
    errorToast: true,
  }));

  const chatShareProvidersMut = createApiMutation(() => ({
    mutate: (chatShareWatchProviders: boolean) =>
      updateMe({ chatShareWatchProviders }),
    errorToast: true,
  }));

  let isPrivate = $derived(settings?.profileAccess !== ProfileAccess.PUBLIC);

  // Only domains the user actually kept visible (see enabledDomains on
  // UserDto) — otherwise a disabled/never-enabled domain (e.g. Livres off,
  // or the early-access ones on a free account) would still show a row here
  // even though it's absent everywhere else in the app.
  const visibleDomainEntries = $derived(
    orderedDomains(auth.user?.domainOrder)
      .filter((id) => auth.user?.enabledDomains.includes(id))
      .map((id): [Domain, (typeof DOMAINS)[Domain]] => [id, DOMAINS[id]]),
  );
  const visibleDomainIds = $derived(visibleDomainEntries.map(([id]) => id));
</script>

{#snippet audienceCombobox(
  label: string,
  current: VisibilityAudience | null,
  onChange: (audience: VisibilityAudience) => void,
)}
  <Combobox
    {label}
    options={AUDIENCES.map((a) => ({
      value: a.id,
      label: a.label,
      disabled: isPrivate && a.id === VisibilityAudience.PUBLIC,
    }))}
    values={current ? [current] : []}
    selectedLabel={current ? undefined : m.settings_privacy_mixed()}
    disabled={audienceMut.loading}
    onChange={([v]) => v && onChange(v as VisibilityAudience)} />
{/snippet}

{#snippet progression()}
  {#if appConfig.gamificationEnabled && auth.user}
    {@const gamificationUser = auth.user}
    <SettingRow
      anchor="hide-progression"
      label={m.settings_hide_progression()}
      description={m.settings_hide_progression_desc()}
      mutation={hideProgressionMut}>
      {#snippet control()}
        <Switch
          label={m.settings_hide_progression()}
          checked={gamificationUser.hideProgression}
          onChange={toggleHideProgression} />
      {/snippet}
    </SettingRow>
  {/if}
{/snippet}

{#snippet discoverable(checked: boolean)}
  <SettingRow
    anchor="member-search"
    label={m.settings_privacy_discoverable()}
    description={m.settings_privacy_discoverable_desc()}
    mutation={discoverableMut}>
    {#snippet control()}
      <Switch
        label={m.settings_privacy_discoverable()}
        {checked}
        onChange={(value) => discoverableMut.mutate(value)} />
    {/snippet}
  </SettingRow>
{/snippet}

{#if appConfig.socialEnabled && settingsQuery.loading}
  <CardRowSkeleton count={3} />
{:else if appConfig.socialEnabled && settings}
  {#if v2}
    <h2 class="setting-title mb-3">{m.settings_privacy_others_see()}</h2>
  {/if}
  <section class="setting-block v2:flex v2:flex-col v2:gap-3">
    <div class={v2 ? "setting-rows" : "contents"}>
      <div
        id="profile-access"
        use:flashAnchor={{ anchor: "profile-access", hash: page.url.hash }}
        class="border-border v2:mb-0 mb-6 flex flex-wrap items-center justify-between gap-4 border-b pb-5">
        <div>
          {#if v2}
            <p class="font-semibold">{m.settings_privacy_profile_label()}</p>
          {:else}
            <h2 class="setting-title">{m.settings_profile_visibility()}</h2>
          {/if}
          <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {#if settings.previewAudiences.length === 0}
              <span class="text-dim">
                {m.settings_privacy_preview_nobody()}
              </span>
            {:else if auth.user?.username}
              <span class="text-dim inline-flex items-center gap-1.5">
                {m.settings_privacy_preview_as()}
              </span>
              {#each settings.previewAudiences as audience (audience)}
                <a
                  href={profilePreviewHref(auth.user.username, audience)}
                  class="border-accent/40 text-accent hover:bg-accent/10 rounded-full border px-2.5 py-0.5 font-semibold transition-colors duration-150">
                  {PREVIEW_LABEL[audience]()}
                </a>
              {/each}
            {/if}
            <button
              type="button"
              class="ink-link text-dim decoration-dim/50 cursor-pointer underline decoration-dotted underline-offset-4"
              onclick={() => (showModesModal = true)}>
              {m.common_learn_more()}
            </button>
          </div>
        </div>
        <div>
          <SegmentedControl
            label={m.settings_privacy_profile_label()}
            options={ACCESS_OPTIONS.map((a) => ({
              label: a.label,
              value: a.id,
            }))}
            value={settings.profileAccess}
            onChange={(v) => setAccess(v as ProfileAccess)} />
        </div>
      </div>

      {#if settings.profileAccess !== ProfileAccess.GHOST}
        {#if v2}
          {@render discoverable(settings.discoverable)}
        {:else}
          <div class="border-border mb-6 border-b pb-5">
            {@render discoverable(settings.discoverable)}
          </div>
        {/if}
      {/if}
    </div>

    {#if settings.profileAccess !== ProfileAccess.GHOST}
      <div class="setting-panel overflow-x-auto">
        <table class="w-full max-w-xl text-sm">
          <thead>
            <tr>
              <td></td>
              {#each FACETS as f (f.id)}
                <th
                  scope="col"
                  class="text-dim pr-2 pb-1 text-left font-semibold">
                  {f.label}
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#if visibleDomainEntries.length > 1}
              <tr class="border-border v2:border-b-0 border-b">
                <th scope="row" class="py-2 pr-3 text-left font-semibold">
                  {m.settings_privacy_all_domains()}
                </th>
                {#each FACETS as f (f.id)}
                  <td class="py-2 pr-2">
                    {@render audienceCombobox(
                      `${m.settings_privacy_all_domains()} · ${f.label}`,
                      commonAudience(audienceOf, visibleDomainIds, f.id),
                      (audience) => setAudienceEverywhere(f.id, audience),
                    )}
                  </td>
                {/each}
              </tr>
            {/if}
            {#each visibleDomainEntries as [domainId, domainInfo] (domainId)}
              <tr>
                <th scope="row" class="py-2 pr-3 text-left font-semibold">
                  {domainInfo.label}
                </th>
                {#each FACETS as f (f.id)}
                  <td class="py-2 pr-2">
                    {@render audienceCombobox(
                      `${domainInfo.label} · ${f.label}`,
                      audienceOf(domainId, f.id),
                      (audience) => setAudience(domainId, f.id, audience),
                    )}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if isPrivate}
        <p class="text-dim mt-2 text-xs">
          {m.settings_private_profile_public_hint()}
        </p>
      {/if}

      {#if auth.user}
        {@const user = auth.user}
        <div class={v2 ? "setting-rows" : "border-border mt-6 border-t pt-6"}>
          <SettingRow
            anchor="review-visibility"
            label={m.settings_privacy_default_reviews()}
            description={m.settings_privacy_default_reviews_hint()}
            mutation={reviewVisibilityMut}>
            {#snippet control()}
              <SegmentedControl
                label={m.common_visibility()}
                options={[
                  { label: m.common_friends(), value: "FRIENDS" },
                  { label: m.common_public(), value: "PUBLIC" },
                ]}
                value={user.defaultReviewVisibility}
                onChange={(v) =>
                  setDefaultReviewVisibility(v as ReviewVisibility)} />
            {/snippet}
          </SettingRow>
          <SettingRow
            anchor="list-visibility"
            label={m.settings_privacy_default_lists()}
            description={m.settings_privacy_default_lists_hint()}
            mutation={listVisibilityMut}>
            {#snippet control()}
              <SegmentedControl
                label={m.common_visibility()}
                options={[
                  { label: m.common_private(), value: "PRIVATE" },
                  { label: m.common_friends(), value: "FRIENDS" },
                  { label: m.common_public(), value: "PUBLIC" },
                ]}
                value={user.defaultListVisibility}
                onChange={(v) =>
                  setDefaultListVisibility(v as ListVisibility)} />
            {/snippet}
          </SettingRow>
          {#if v2}{@render progression()}{/if}
        </div>
      {/if}
    {/if}

    {#if appConfig.gamificationEnabled && (!v2 || settings.profileAccess === ProfileAccess.GHOST)}
      <div class={v2 ? "setting-rows" : "border-border mt-6 border-t pt-6"}>
        {@render progression()}
      </div>
    {/if}

    <p class="text-dim v2:mt-0 v2:text-sm mt-4 text-xs">
      {m.settings_privacy_content_hint()}
    </p>
  </section>

  {#if appConfig.chatEnabled && auth.user}
    {@const chatUser = auth.user}
    <section class="setting-block v2:mt-10 mt-5">
      <h2 class="setting-title">{m.settings_chat_title()}</h2>
      <p
        class="text-dim v2:mb-3 v2:text-soft v2:text-[0.9375rem] mt-0.5 mb-2 text-xs">
        {m.settings_chat_description()}
      </p>
      <div class="setting-rows">
        <SettingRow
          anchor="chat-presence"
          label={m.settings_chat_presence()}
          description={m.settings_chat_presence_desc()}
          mutation={chatPresenceMut}>
          {#snippet control()}
            <Switch
              label={m.settings_chat_presence()}
              checked={chatUser.chatShowPresence}
              onChange={(value) => chatPresenceMut.mutate(value)} />
          {/snippet}
        </SettingRow>
        <SettingRow
          anchor="chat-read-receipts"
          label={m.settings_chat_read_receipts()}
          description={m.settings_chat_read_receipts_desc()}
          mutation={chatReadReceiptsMut}>
          {#snippet control()}
            <Switch
              label={m.settings_chat_read_receipts()}
              checked={chatUser.chatShowReadReceipts}
              onChange={(value) => chatReadReceiptsMut.mutate(value)} />
          {/snippet}
        </SettingRow>
        <SettingRow
          anchor="chat-share-providers"
          label={m.settings_chat_share_providers()}
          description={m.settings_chat_share_providers_desc()}
          mutation={chatShareProvidersMut}>
          {#snippet control()}
            <Switch
              label={m.settings_chat_share_providers()}
              checked={chatUser.chatShareWatchProviders}
              onChange={(value) => chatShareProvidersMut.mutate(value)} />
          {/snippet}
        </SettingRow>
      </div>
    </section>
  {/if}
{/if}

<p class="setting-heading">
  {m.settings_go_further()}
</p>
<ul class="setting-list">
  <li>
    <SettingsLinkRow icon="eye" href={sectionHref("export/what-we-know")}>
      <span class="min-w-0 flex-1">
        <span class="block font-semibold">
          {m.settings_data_overview_title()}
        </span>
        <span class="text-dim block truncate text-sm">
          {m.settings_data_overview_link_description()}
        </span>
      </span>
    </SettingsLinkRow>
  </li>
</ul>

{#if showModesModal && v2}
  <PrivacyModesModal
    current={settings?.profileAccess ?? ProfileAccess.PUBLIC}
    onclose={() => (showModesModal = false)} />
{:else if showModesModal}
  <Modal
    title={m.settings_privacy_modes_title()}
    wide
    onclose={() => (showModesModal = false)}>
    <div class="space-y-3">
      {#each ACCESS as a (a.id)}
        <div>
          <p class="font-semibold">{a.label}</p>
          <p class="text-dim text-sm">{a.desc}</p>
        </div>
      {/each}
    </div>
    <div class="mt-5 overflow-x-auto">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-border border-b">
            <th class="py-2 pr-3 font-semibold">{m.common_action()}</th>
            <th class="px-3 py-2 font-semibold">{m.common_public()}</th>
            <th class="px-3 py-2 font-semibold">{m.common_private()}</th>
            <th class="py-2 pl-3 font-semibold">{m.profile_ghost()}</th>
          </tr>
        </thead>
        <tbody class="divide-border divide-y">
          {#each MODE_MATRIX as row (row.action)}
            <tr>
              <td class="text-dim py-2 pr-3">{row.action}</td>
              <td class="px-3 py-2">{row.public}</td>
              <td class="px-3 py-2">{row.private}</td>
              <td class="py-2 pl-3">{row.ghost}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </Modal>
{/if}

{#if confirmingGhost && ghostImpact}
  <GhostSwitchModal
    impact={ghostImpact}
    loading={ghostSwitchMut.loading}
    onconfirm={confirmGhostSwitch}
    onclose={() => (confirmingGhost = false)} />
{/if}
