<script lang="ts">
  import DateField from "#lib/ui/DateField.svelte";
  import type { ReportDto } from "#lib/api/generated/contracts.js";
  import ModerationStatementFields from "#lib/admin/ModerationStatementFields.svelte";
  import { USER_LIMITS } from "@loomkeep/shared/contracts";
  import { reportTargetLabel } from "#lib/reports/report-target-label.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Banner from "#lib/ui/Banner.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import {
    REPORT_CATEGORY_LABELS,
    REPORT_MOTIF_LABELS,
    REPORT_PROFILE_PART_LABELS,
  } from "#lib/constants/report-labels.js";
  import { formatDateTime } from "#lib/ui/format.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { ComponentProps, Snippet } from "svelte";
  import { slide } from "svelte/transition";
  import {
    type DecisionDraft,
    type DecisionMode,
    choosesProfileMeasure,
  } from "./report-decision";

  // DSA art. 17: the admin must state the facts and legal basis before a
  // measure fires the notice. One modal for every measure; `mode` picks what
  // it applies.
  let {
    report,
    mode,
    draft = $bindable(),
    suspendUntil,
    busy,
    error,
    fieldErrors,
    ondecide,
    onclose,
  }: {
    report: ReportDto;
    mode: DecisionMode;
    draft: DecisionDraft;
    suspendUntil: Date | null;
    busy: boolean;
    error: string | null;
    fieldErrors: ComponentProps<
      typeof ModerationStatementFields
    >["fieldErrors"];
    ondecide: () => void;
    onclose: () => void;
  } = $props();

  const reduced = prefersReducedMotion();

  const author = $derived(
    report.target?.targetOwnerUsername ?? report.targetOwner?.username ?? null,
  );
  const quoted = $derived(
    report.target && reportTargetLabel(report.targetType, report.target),
  );
  const SUSPEND_OPTIONS = [
    ...(["7", "30", "90"] as const).map((days) => ({
      value: days,
      label: m.admin_reports_suspend_days({ count: days }),
    })),
    { value: "custom" as const, label: m.admin_reports_suspend_custom() },
  ];
  const profileMeasureChosen = $derived(
    choosesProfileMeasure(draft, suspendUntil),
  );
</script>

<Modal
  title={mode === "profile"
    ? m.admin_reports_measure_title({
        username: `@${report.target?.targetOwnerUsername ?? ""}`,
      })
    : mode === "list-remove"
      ? m.admin_reports_list_remove()
      : mode === "list-edit"
        ? m.admin_reports_list_record_edit()
        : m.admin_reports_remove_title()}
  {onclose}>
  {#if mode === "profile"}
    {#if report.profilePart}
      <p class="text-dim text-sm">
        {m.admin_reports_reported_part({
          part: REPORT_PROFILE_PART_LABELS[report.profilePart],
        })}
        {#if report.category}
          · {REPORT_CATEGORY_LABELS[report.category]}
          {#if report.motif}· {REPORT_MOTIF_LABELS[report.motif]}{/if}
        {/if}
      </p>
    {/if}
    <div
      class="border-border divide-border v2:bg-bg v2:divide-surface-2 v2:rounded-[14px] v2:border-0 mt-3 divide-y rounded-lg border px-3">
      {@render measureRow(
        "measure-avatar",
        m.admin_reports_measure_avatar(),
        m.admin_reports_measure_avatar_hint(),
        () => draft.removeAvatar,
        (v) => (draft.removeAvatar = v),
      )}
      {@render measureRow(
        "measure-bio",
        m.admin_reports_measure_bio(),
        null,
        () => draft.clearBio,
        (v) => (draft.clearBio = v),
      )}
      {@render measureRow(
        "measure-name",
        m.admin_reports_measure_name(),
        m.admin_reports_measure_name_hint(),
        () => draft.changeName,
        (v) => (draft.changeName = v),
        nameInput,
      )}
      {@render measureRow(
        "measure-suspend",
        m.admin_reports_measure_suspend(),
        m.admin_reports_measure_suspend_hint(),
        () => draft.suspend,
        (v) => (draft.suspend = v),
        suspendPicker,
      )}
      <label class="flex cursor-pointer items-start gap-2.5 py-2.5">
        <input
          id="measure-delete"
          type="checkbox"
          class="accent-danger mt-0.5 h-4 w-4 shrink-0"
          bind:checked={draft.deleteAccount} />
        <span>
          <span class="text-danger block text-sm font-semibold">
            {m.admin_reports_measure_delete()}
          </span>
          <span class="text-dim block text-xs">
            {m.admin_reports_measure_delete_hint()}
          </span>
        </span>
      </label>
    </div>
    {#if suspendUntil && !draft.deleteAccount}
      <p
        class="bg-surface-2 text-dim mt-3 rounded-lg px-3 py-2 text-xs"
        transition:slide={{ duration: reduced ? 0 : 180 }}>
        {m.admin_reports_suspend_effects({
          date: formatDateTime(suspendUntil),
        })}
      </p>
    {/if}
  {:else}
    {#if isUiV2()}
      {#if quoted}
        <blockquote class="bg-bg flex gap-3 rounded-[14px] p-3.5">
          {#if author}<Avatar seed={author} size={42} />{/if}
          <div class="min-w-0">
            {#if author}<p class="font-semibold">@{author}</p>{/if}
            <p class="text-soft line-clamp-4 wrap-anywhere">{quoted}</p>
          </div>
        </blockquote>
      {/if}
      <ul class="text-soft mt-4 flex flex-col gap-2.5 text-[0.9375rem]">
        <li class="flex gap-3">
          <Icon
            name={mode === "list-edit" ? "edit" : "eye-off"}
            class="text-dim mt-0.5 h-5 w-5 shrink-0" />
          {mode === "list-edit"
            ? m.admin_reports_effect_list_edited()
            : mode === "list-remove"
              ? m.admin_reports_effect_list()
              : report.targetType === "COMMENT"
                ? m.admin_reports_effect_comment()
                : m.admin_reports_effect_removed()}
        </li>
        <li class="flex gap-3">
          <Icon name="mail" class="text-dim mt-0.5 h-5 w-5 shrink-0" />
          {author
            ? m.admin_reports_effect_notice({ username: `@${author}` })
            : m.admin_reports_effect_notice_author()}
        </li>
      </ul>
    {:else}
      <p class="text-dim text-sm">
        {mode === "list-remove"
          ? m.admin_reports_list_remove_description()
          : mode === "list-edit"
            ? m.admin_reports_list_edit_description()
            : m.admin_reports_remove_description()}
      </p>
    {/if}
  {/if}

  <ModerationStatementFields
    idPrefix="takedown"
    bind:reasonText={draft.reasonText}
    bind:legalBasis={draft.legalBasis}
    bind:tosClause={draft.tosClause}
    disabled={false}
    reasonPlaceholder={m.admin_reports_reason_placeholder()}
    clausePlaceholder={m.moderation_terms_conduct()}
    inlineErrors
    factsLabel={isUiV2() ? m.admin_reports_facts_label() : undefined}
    clauseLabel={isUiV2() ? m.admin_reports_clause_label() : undefined}
    {fieldErrors} />

  {#if error}
    <Banner variant="error" class="mt-3">{error}</Banner>
  {/if}

  {#snippet actions()}
    <div class="flex justify-end gap-2">
      <button
        type="button"
        class="btn btn-ghost"
        disabled={busy}
        onclick={onclose}>
        {m.common_cancel()}
      </button>
      <button
        type="button"
        class="btn {mode === 'list-edit' ||
        (mode === 'profile' && !draft.deleteAccount)
          ? 'btn-primary'
          : 'btn-danger'}"
        disabled={busy ||
          !draft.reasonText.trim() ||
          (mode === "profile" && !profileMeasureChosen)}
        onclick={ondecide}>
        {#if busy}
          {mode === "take-down"
            ? m.admin_reports_removing()
            : m.common_loading()}
        {:else if mode === "profile"}
          {draft.deleteAccount
            ? m.admin_reports_measure_delete()
            : m.common_apply()}
        {:else if mode === "list-edit"}
          {m.admin_reports_record()}
        {:else if mode === "list-remove"}
          {m.common_delete()}
        {:else}
          {m.common_remove()}
        {/if}
      </button>
    </div>
  {/snippet}
</Modal>

{#snippet measureRow(
  id: string,
  label: string,
  hint: string | null,
  get: () => boolean,
  set: (value: boolean) => void,
  extra: Snippet | null = null,
)}
  <div class="py-2.5">
    <label
      class="flex cursor-pointer items-start gap-2.5 {draft.deleteAccount
        ? 'opacity-50'
        : ''}">
      <input
        {id}
        type="checkbox"
        class="accent-accent mt-0.5 h-4 w-4 shrink-0"
        disabled={draft.deleteAccount}
        checked={get() && !draft.deleteAccount}
        onchange={(e) => set(e.currentTarget.checked)} />
      <span>
        <span class="block text-sm font-semibold">{label}</span>
        {#if hint}<span class="text-dim block text-xs">{hint}</span>{/if}
      </span>
    </label>
    <!-- The row's own input sits inside it, under its label: the divider
         stays above the whole row instead of cutting it in two. -->
    {#if extra && get() && !draft.deleteAccount}
      <div
        class="pt-2.5 pl-6.5"
        transition:slide={{ duration: reduced ? 0 : 180 }}>
        {@render extra()}
      </div>
    {/if}
  </div>
{/snippet}

{#snippet nameInput()}
  <input
    id="measure-name-value"
    class="input text-sm"
    maxlength={USER_LIMITS.displayName}
    aria-label={m.admin_reports_measure_name_label()}
    placeholder={m.admin_reports_measure_name_label()}
    bind:value={draft.newDisplayName} />
{/snippet}

{#snippet suspendPicker()}
  <SegmentedControl
    label={m.admin_reports_suspend_end()}
    options={SUSPEND_OPTIONS}
    value={draft.suspendFor}
    onChange={(v) => (draft.suspendFor = v)} />
  {#if draft.suspendFor === "custom"}
    <div class="pt-2" transition:slide={{ duration: reduced ? 0 : 180 }}>
      <DateField
        id="measure-suspend-date"
        class="v2:w-44 w-auto text-sm"
        label={m.admin_reports_suspend_end()}
        bind:value={draft.suspendDate} />
    </div>
  {/if}
{/snippet}
