<script lang="ts">
  import {
    dismissAdminSurvey,
    getAdminSurvey,
    markAdminSurveyShown,
    sendAdminSurvey,
  } from "#lib/api/admin.js";
  import type { InstanceSurveyAnswersRequestDto } from "#lib/api/generated/contracts.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    ACQUISITION_SOURCE_LABELS,
    acquisitionSourceOrder,
  } from "#lib/constants/acquisition-sources.js";
  import { ROADMAP_URL } from "#lib/constants/external-links.js";
  import {
    SURVEY_AUDIENCE_LABELS,
    SURVEY_HOSTING_LABELS,
    SURVEY_MEDIA_LABELS,
    SURVEY_PREVIOUS_TOOL_LABELS,
    SURVEY_REASON_LABELS,
  } from "#lib/constants/instance-survey.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { INSTANCE_SURVEY_MAX_LENGTH } from "@loomkeep/shared/contracts";
  import {
    SurveyAudience,
    SurveyHosting,
    SurveyMedia,
    SurveyPreviousTool,
    SurveyReason,
    type AcquisitionSource,
  } from "@loomkeep/shared/enums";
  import { fly, slide } from "svelte/transition";
  import { surveyDialog } from "./survey-dialog.svelte.js";

  const reduced = prefersReducedMotion();
  const v2 = isUiV2();

  const survey = createApiQuery(() => ({
    key: keys.admin.survey(),
    fetch: getAdminSurvey,
    retry: 0,
  }));

  const shownMut = createApiMutation(() => ({
    mutate: markAdminSurveyShown,
    invalidates: invalidate.adminSurvey(),
  }));
  const dismissMut = createApiMutation(() => ({
    mutate: dismissAdminSurvey,
    invalidates: invalidate.adminSurvey(),
    onSuccess: close,
  }));
  const sendMut = createApiMutation(() => ({
    mutate: sendAdminSurvey,
    invalidates: invalidate.adminSurvey(),
    onSuccess: () => (sent = true),
  }));

  let audience = $state<SurveyAudience | null>(null);
  let hosting = $state<SurveyHosting | null>(null);
  let source = $state<AcquisitionSource | null>(null);
  let reasons = $state<SurveyReason[]>([]);
  let media = $state<SurveyMedia[]>([]);
  let previousTools = $state<SurveyPreviousTool[]>([]);
  let missing = $state("");
  let email = $state("");
  let sent = $state(false);
  let detailsOpen = $state(false);

  const LAST_STEP = 2;
  let step = $state(0);
  let forward = $state(true);
  function go(by: 1 | -1) {
    forward = by > 0;
    step += by;
  }

  // The dialog comes up by itself once; closed, it is a row on the dashboard.
  let offered = false;
  $effect(() => {
    if (survey.data?.state !== "modal" || offered) return;
    offered = true;
    surveyDialog.open = true;
    shownMut.mutate();
  });

  const sourceOrder = acquisitionSourceOrder(null);

  const audienceOptions = $derived(
    Object.values(SurveyAudience).map((id) => ({
      id,
      label: SURVEY_AUDIENCE_LABELS[id](),
    })),
  );
  const hostingOptions = $derived(
    Object.values(SurveyHosting).map((id) => ({
      id,
      label: SURVEY_HOSTING_LABELS[id](),
    })),
  );
  const sourceOptions = $derived(
    sourceOrder.map((id) => ({ id, label: ACQUISITION_SOURCE_LABELS[id]() })),
  );
  const reasonOptions = $derived(
    Object.values(SurveyReason).map((id) => ({
      id,
      label: SURVEY_REASON_LABELS[id](),
    })),
  );
  const mediaOptions = $derived(
    Object.values(SurveyMedia).map((id) => ({
      id,
      label: SURVEY_MEDIA_LABELS[id](),
    })),
  );
  const previousOptions = $derived(
    Object.values(SurveyPreviousTool).map((id) => ({
      id,
      label: SURVEY_PREVIOUS_TOOL_LABELS[id](),
    })),
  );

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value)
      ? list.filter((item) => item !== value)
      : [...list, value];
  }

  const emailInvalid = $derived(
    email.trim() !== "" && !/^\S+@\S+\.\S+$/.test(email.trim()),
  );

  // An address alone is no answer: the survey is about the instance.
  const canSend = $derived(
    !!audience ||
      !!hosting ||
      !!source ||
      reasons.length > 0 ||
      media.length > 0 ||
      previousTools.length > 0 ||
      missing.trim() !== "",
  );

  const lines = $derived.by(() => {
    const rows: { key: string; label: string; value: string }[] = [];
    const add = (key: string, label: string, value: string) =>
      rows.push({ key, label, value });
    const names = <T,>(ids: T[], labels: Record<string, () => string>) =>
      ids.map((id) => labels[id as string]()).join(" · ");

    if (audience)
      add(
        "audience",
        m.admin_survey_line_audience(),
        SURVEY_AUDIENCE_LABELS[audience](),
      );
    if (hosting)
      add(
        "hosting",
        m.admin_survey_line_hosting(),
        SURVEY_HOSTING_LABELS[hosting](),
      );
    if (source)
      add(
        "source",
        m.admin_survey_line_source(),
        ACQUISITION_SOURCE_LABELS[source](),
      );
    if (reasons.length)
      add(
        "reasons",
        m.admin_survey_line_reasons(),
        names(reasons, SURVEY_REASON_LABELS),
      );
    if (media.length)
      add(
        "media",
        m.admin_survey_line_media(),
        names(media, SURVEY_MEDIA_LABELS),
      );
    if (previousTools.length)
      add(
        "previous",
        m.admin_survey_line_previous(),
        names(previousTools, SURVEY_PREVIOUS_TOOL_LABELS),
      );
    if (missing.trim())
      add("missing", m.admin_survey_line_missing(), `“${missing.trim()}”`);
    if (email.trim())
      add(
        "email",
        m.admin_survey_line_email(),
        m.admin_survey_line_email_value(),
      );
    add("version", m.admin_survey_line_version(), appConfig.version);
    add(
      "language",
      m.common_language(),
      (auth.user?.locale ?? "").toUpperCase(),
    );

    return rows;
  });

  function close() {
    surveyDialog.open = false;
  }

  function send() {
    const body: InstanceSurveyAnswersRequestDto = {
      audience: audience ?? undefined,
      hosting: hosting ?? undefined,
      source: source ?? undefined,
      reasons: reasons.length ? reasons : undefined,
      media: media.length ? media : undefined,
      previousTools: previousTools.length ? previousTools : undefined,
      missing: missing.trim() || undefined,
      email: email.trim() || undefined,
    };
    sendMut.mutate(body);
  }
</script>

{#snippet question(title: string, hint?: string)}
  <legend class="v2:mb-2.5 v2:text-base mb-2 p-0 text-sm font-bold">
    {title}
    {#if hint && v2}
      <span class="text-dim ml-1 text-sm font-normal">
        {m.admin_survey_several()}
      </span>
    {:else if hint}
      <span class="text-dim font-normal">({hint})</span>
    {/if}
  </legend>
{/snippet}

{#snippet choices(
  options: { id: string; label: string }[],
  isOn: (id: string) => boolean,
  pick: (id: string) => void,
)}
  <div class="flex flex-wrap gap-2">
    {#each options as option (option.id)}
      <button
        type="button"
        class={v2 ? "answer" : `chip ${isOn(option.id) ? "chip-on" : ""}`}
        aria-pressed={isOn(option.id)}
        onclick={() => pick(option.id)}>
        {option.label}
      </button>
    {/each}
  </div>
{/snippet}

{#snippet askAudience()}
  <fieldset>
    {@render question(m.admin_survey_q_audience())}
    {@render choices(
      audienceOptions,
      (id) => audience === id,
      (id) => (audience = audience === id ? null : (id as SurveyAudience)),
    )}
  </fieldset>
{/snippet}

{#snippet askHosting()}
  <fieldset>
    {@render question(m.admin_survey_q_hosting())}
    {@render choices(
      hostingOptions,
      (id) => hosting === id,
      (id) => (hosting = hosting === id ? null : (id as SurveyHosting)),
    )}
  </fieldset>
{/snippet}

{#snippet askSource()}
  <fieldset>
    {@render question(m.admin_survey_q_source())}
    {@render choices(
      sourceOptions,
      (id) => source === id,
      (id) => (source = source === id ? null : (id as AcquisitionSource)),
    )}
  </fieldset>
{/snippet}

{#snippet askReasons()}
  <fieldset>
    {@render question(
      m.admin_survey_q_reasons(),
      m.admin_survey_q_reasons_hint(),
    )}
    {@render choices(
      reasonOptions,
      (id) => reasons.includes(id as SurveyReason),
      (id) => (reasons = toggle(reasons, id as SurveyReason)),
    )}
  </fieldset>
{/snippet}

{#snippet askMedia()}
  <fieldset>
    {@render question(
      m.admin_survey_q_media(),
      m.admin_survey_q_reasons_hint(),
    )}
    {@render choices(
      mediaOptions,
      (id) => media.includes(id as SurveyMedia),
      (id) => (media = toggle(media, id as SurveyMedia)),
    )}
  </fieldset>
{/snippet}

{#snippet askPrevious()}
  <fieldset>
    {@render question(
      m.admin_survey_q_previous(),
      m.admin_survey_q_reasons_hint(),
    )}
    {@render choices(
      previousOptions,
      (id) => previousTools.includes(id as SurveyPreviousTool),
      (id) => (previousTools = toggle(previousTools, id as SurveyPreviousTool)),
    )}
  </fieldset>
{/snippet}

{#snippet askMissing()}
  <div>
    <label
      for="survey-missing"
      class="mb-2 flex items-baseline justify-between text-sm font-bold">
      {m.admin_survey_q_missing()}
      <span class="timecode text-xs font-normal">
        {missing.length} / {INSTANCE_SURVEY_MAX_LENGTH.missing}
      </span>
    </label>
    <textarea
      id="survey-missing"
      class="input resize-y"
      rows="3"
      maxlength={INSTANCE_SURVEY_MAX_LENGTH.missing}
      placeholder={m.admin_survey_missing_placeholder()}
      bind:value={missing}></textarea>
  </div>
{/snippet}

{#snippet askEmail()}
  <div>
    <label for="survey-email" class="mb-0.5 block text-sm font-bold">
      {m.admin_survey_q_email()}
    </label>
    <p class="text-dim mb-2 text-xs">{m.admin_survey_email_hint()}</p>
    <input
      id="survey-email"
      class="input"
      type="email"
      autocomplete="off"
      maxlength={INSTANCE_SURVEY_MAX_LENGTH.email}
      aria-invalid={emailInvalid}
      bind:value={email} />
  </div>
{/snippet}

{#snippet whatIsSent()}
  <div>
    <button
      type="button"
      class="btn-text"
      aria-expanded={detailsOpen}
      onclick={() => (detailsOpen = !detailsOpen)}>
      <Icon
        name="chevron-right"
        class="h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none {detailsOpen
          ? 'rotate-90'
          : ''}" />
      {m.admin_survey_sent_toggle()}
    </button>
    {#if detailsOpen}
      <div
        class="bg-surface-2 mt-2 rounded-lg px-3.5 py-3 text-sm"
        transition:slide={{ duration: reduced ? 0 : 200 }}>
        {#if !canSend}
          <p class="text-dim">{m.admin_survey_sent_empty()}</p>
        {:else}
          <dl class="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1">
            {#each lines as line (line.key)}
              <dt class="timecode pt-0.5 text-xs">{line.label}</dt>
              <dd class="min-w-0 break-words">{line.value}</dd>
            {/each}
          </dl>
        {/if}
        <p class="text-dim mt-2 text-xs">{m.admin_survey_sent_note()}</p>
      </div>
    {/if}
  </div>
{/snippet}

{#if surveyDialog.open}
  <!-- The V1 shows them all at once, in the same order. -->
  {@const STEPS = v2
    ? [
        [askAudience, askHosting, askMedia],
        [askSource, askReasons, askPrevious],
        [askMissing, askEmail, whatIsSent],
      ]
    : [
        [askAudience, askHosting, askSource, askReasons, askMedia],
        [askPrevious, askMissing, askEmail, whatIsSent],
      ]}
  <Modal
    title={m.admin_survey_title()}
    description={sent
      ? undefined
      : v2
        ? m.admin_survey_short_intro()
        : m.admin_survey_intro()}
    wide
    onclose={close}>
    {#if sent}
      <div class="flex flex-col items-center gap-3 py-6 text-center">
        <span
          class="bg-success flex h-12 w-12 items-center justify-center rounded-full text-black">
          <Icon name="check" class="h-6 w-6" />
        </span>
        <h3 class="font-display text-lg font-bold">
          {m.admin_survey_thanks_title()}
        </h3>
        <p class="text-dim max-w-xs text-sm">{m.admin_survey_thanks_text()}</p>
      </div>
    {:else}
      {#if v2}
        <div class="mb-5 flex gap-1.5" aria-hidden="true">
          {#each STEPS as _, i (i)}
            <span
              class="bg-surface-2 h-1.5 flex-1 overflow-hidden rounded-full">
              <span
                class="bg-accent block h-full origin-left transition-[scale] duration-300 ease-out motion-reduce:transition-none {i <=
                step
                  ? 'scale-x-100'
                  : 'scale-x-0'}"></span>
            </span>
          {/each}
        </div>
        <p class="sr-only" aria-live="polite">
          {m.admin_survey_step({ step: step + 1, total: STEPS.length })}
        </p>
      {/if}
      <div class="v2:gap-6 flex flex-col gap-5">
        {#if v2}
          {#key step}
            <div
              class="flex flex-col gap-6 sm:min-h-72"
              in:fly={{ x: forward ? 18 : -18, duration: reduced ? 0 : 220 }}>
              {#each STEPS[step] as ask (ask)}{@render ask()}{/each}
            </div>
          {/key}
        {:else}
          {#each STEPS.flat() as ask (ask)}{@render ask()}{/each}
        {/if}
        {#if sendMut.error || dismissMut.error}
          <Banner variant="error">{sendMut.error ?? dismissMut.error}</Banner>
        {/if}
      </div>
    {/if}

    {#snippet actions()}
      {#if sent}
        <div class="flex flex-wrap items-center justify-end gap-2">
          <a
            href={ROADMAP_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-ghost">
            {m.admin_survey_roadmap()}
          </a>
          <button type="button" class="btn btn-primary" onclick={close}>
            {m.common_close()}
          </button>
        </div>
      {:else}
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="btn-text"
            disabled={dismissMut.loading}
            onclick={() => dismissMut.mutate()}>
            {m.admin_survey_never()}
          </button>
          <span class="flex-1"></span>
          {#if v2 && step > 0}
            <button type="button" class="btn btn-ghost" onclick={() => go(-1)}>
              {m.common_back()}
            </button>
          {:else}
            <button type="button" class="btn btn-ghost" onclick={close}>
              {m.common_later()}
            </button>
          {/if}
          {#if v2 && step < LAST_STEP}
            <button type="button" class="btn btn-primary" onclick={() => go(1)}>
              {m.common_next()}
            </button>
          {:else}
            <button
              type="button"
              class="btn btn-primary"
              disabled={!canSend || emailInvalid || sendMut.loading}
              onclick={send}>
              {m.common_send()}
            </button>
          {/if}
        </div>
      {/if}
    {/snippet}
  </Modal>
{/if}
