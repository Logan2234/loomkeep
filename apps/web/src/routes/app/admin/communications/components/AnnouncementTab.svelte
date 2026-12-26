<script lang="ts">
  import DateTimeField from "#lib/ui/DateTimeField.svelte";
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import { Locale } from "@loomkeep/shared/catalog";
  import {
    ANNOUNCEMENT_MAX_LENGTH,
    ANNOUNCEMENT_PLACEMENTS,
    ANNOUNCEMENT_SEVERITIES,
    ANNOUNCEMENT_TEMPLATES,
  } from "@loomkeep/shared/contracts";

  import { clearAnnouncement, setAnnouncement } from "#lib/api/admin.js";
  import { getAnnouncement } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import NewsBannerStrip from "#lib/shell/NewsBannerStrip.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import {
    draftFrom,
    draftToRequest,
    emptyDraft,
    isDraftPublishable,
    previewOf,
    type AnnouncementDraft,
  } from "./announcement-draft";

  const EXAMPLE_HREF = "https://status.example.com";

  const templateLabels = {
    maintenance_scheduled: () =>
      m.admin_announcement_template_maintenance_scheduled(),
    degraded_service: () => m.admin_announcement_template_degraded_service(),
    work_in_progress: () => m.admin_announcement_template_work_in_progress(),
    custom: () => m.admin_announcement_template_custom(),
  };
  const placementLabels = {
    all: () => m.admin_announcement_placement_all(),
    app: () => m.admin_announcement_placement_app(),
    public: () => m.admin_announcement_placement_public(),
  };
  const severityLabels = {
    info: () => m.news_banner_label_info(),
    warning: () => m.news_banner_label_warning(),
  };
  const languages = new Intl.DisplayNames([getLocale()], { type: "language" });

  const query = createApiQuery(() => ({
    key: keys.announcement(),
    fetch: getAnnouncement,
  }));

  let draft = $state<AnnouncementDraft>(emptyDraft());
  // The saved announcement fills the form once; a refetch must not overwrite
  // what the admin is typing.
  let filled = $state(false);
  $effect(() => {
    if (filled || !query.data) return;
    filled = true;
    if (query.data.announcement) draft = draftFrom(query.data.announcement);
  });

  const saved = $derived(query.data?.announcement ?? null);

  const publishMut = createApiMutation(() => ({
    mutate: () => setAnnouncement(draftToRequest(draft)),
    invalidates: invalidate.announcement(),
    successToast: m.admin_announcement_published(),
  }));

  const removeMut = createApiMutation(() => ({
    mutate: () => clearAnnouncement(),
    invalidates: invalidate.announcement(),
    successToast: m.admin_announcement_removed(),
    onSuccess: () => (draft = emptyDraft()),
  }));

  const error = $derived(publishMut.error ?? removeMut.error);
  const publishable = $derived(isDraftPublishable(draft));
</script>

{#if query.error}
  <QueryErrorBanner message={query.error} queryKey={keys.announcement()} />
{:else if query.loading}
  <div class="card h-40 max-w-xl animate-pulse" aria-label={m.common_loading()}>
  </div>
{:else}
  <div class="max-w-xl space-y-6">
    <p class="text-dim text-sm">{m.admin_announcement_intro()}</p>

    <section
      class="card v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 space-y-4 p-4 md:p-5">
      <div>
        <span class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
          {m.admin_announcement_template()}
        </span>
        <Combobox
          label={m.admin_announcement_template()}
          options={ANNOUNCEMENT_TEMPLATES.map((value) => ({
            value,
            label: templateLabels[value](),
          }))}
          values={[draft.template]}
          onChange={(values) => {
            draft.template = values[0] as AnnouncementDraft["template"];
          }} />
      </div>

      {#if draft.template === "maintenance_scheduled"}
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              for="announcement-maintenance-start"
              class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
              {m.admin_announcement_maintenance_start()}
            </label>
            <DateTimeField
              id="announcement-maintenance-start"
              label={m.admin_announcement_maintenance_start()}
              class="text-sm"
              bind:value={draft.maintenanceStart} />
          </div>
          <div>
            <label
              for="announcement-maintenance-end"
              class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
              {m.admin_announcement_maintenance_end()}
            </label>
            <DateTimeField
              id="announcement-maintenance-end"
              label={m.admin_announcement_maintenance_end()}
              class="text-sm"
              bind:value={draft.maintenanceEnd} />
          </div>
        </div>
      {:else if draft.template === "custom"}
        <div class="space-y-3">
          {#each Locale as locale (locale)}
            <div>
              <label
                for="announcement-text-{locale}"
                class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
                {languages.of(locale)}
              </label>
              <textarea
                id="announcement-text-{locale}"
                bind:value={draft.texts[locale]}
                maxlength={ANNOUNCEMENT_MAX_LENGTH.text}
                rows="2"
                class="input resize-none text-sm"></textarea>
            </div>
          {/each}
          <p class="text-dim text-xs">{m.admin_announcement_texts_hint()}</p>
        </div>
      {/if}

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <span class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
            {m.admin_announcement_severity()}
          </span>
          <Combobox
            label={m.admin_announcement_severity()}
            options={ANNOUNCEMENT_SEVERITIES.map((value) => ({
              value,
              label: severityLabels[value](),
            }))}
            values={[draft.severity]}
            onChange={(values) => {
              draft.severity = values[0] as AnnouncementDraft["severity"];
            }} />
        </div>
        <div>
          <span class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
            {m.admin_announcement_placement()}
          </span>
          <Combobox
            label={m.admin_announcement_placement()}
            options={ANNOUNCEMENT_PLACEMENTS.map((value) => ({
              value,
              label: placementLabels[value](),
            }))}
            values={[draft.placement]}
            onChange={(values) => {
              draft.placement = values[0] as AnnouncementDraft["placement"];
            }} />
        </div>
      </div>

      <label class="flex items-center justify-between gap-3 text-sm">
        {m.admin_announcement_dismissible()}
        <input
          type="checkbox"
          name="dismissible"
          bind:checked={draft.dismissible}
          class="accent-accent h-4 w-4 shrink-0" />
      </label>

      <div>
        <label
          for="announcement-href"
          class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
          {m.admin_announcement_href()}
          {m.common_optional_parentheses()}
        </label>
        <input
          id="announcement-href"
          type="text"
          bind:value={draft.href}
          maxlength={ANNOUNCEMENT_MAX_LENGTH.href}
          placeholder={EXAMPLE_HREF}
          class="input text-sm" />
        <p class="text-dim mt-1 text-xs">{m.admin_announcement_href_hint()}</p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            for="announcement-starts-at"
            class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
            {m.admin_announcement_window_start()}
            {m.common_optional_parentheses()}
          </label>
          <DateTimeField
            id="announcement-starts-at"
            label={m.admin_announcement_window_start()}
            class="text-sm"
            bind:value={draft.startsAt} />
        </div>
        <div>
          <label
            for="announcement-ends-at"
            class="text-dim v2:text-sm mb-1 block text-xs font-semibold">
            {m.admin_announcement_window_end()}
            {m.common_optional_parentheses()}
          </label>
          <DateTimeField
            id="announcement-ends-at"
            label={m.admin_announcement_window_end()}
            class="text-sm"
            bind:value={draft.endsAt} />
        </div>
      </div>
      <p class="text-dim -mt-2 text-xs">{m.admin_announcement_window_hint()}</p>
    </section>

    {#if publishable}
      <section>
        <h2 class="text-dim v2:text-sm mb-2 text-xs font-semibold">
          {m.admin_announcement_preview()}
        </h2>
        <!-- inert: the preview's button and close do nothing here. -->
        <div class="border-border overflow-hidden rounded-lg border" inert>
          <NewsBannerStrip banner={previewOf(draft)} />
        </div>
      </section>
    {/if}

    {#if error}<Banner variant="error">{error}</Banner>{/if}

    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        class="btn btn-primary"
        disabled={!publishable || publishMut.loading}
        onclick={() => publishMut.mutate()}>
        <BusyLabel busy={publishMut.loading} busyLabel={m.common_sending()}>
          {m.common_publish()}
        </BusyLabel>
      </button>
      {#if saved}
        <button
          type="button"
          class="btn btn-ghost"
          disabled={removeMut.loading}
          onclick={() => removeMut.mutate()}>
          {m.common_remove()}
        </button>
      {/if}
    </div>
  </div>
{/if}
