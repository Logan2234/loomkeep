<script lang="ts">
  import type { ReportDto } from "#lib/api/generated/contracts.js";
  import {
    REPORT_PROFILE_PART_LABELS,
    REPORT_TARGET_LABELS,
  } from "#lib/constants/report-labels.js";
  import { m } from "#lib/paraglide/messages.js";
  import Avatar from "#lib/ui/Avatar.svelte";
  import { formatDateTime } from "#lib/ui/format.js";
  import type { ReportResolution } from "@loomkeep/shared/contracts";
  import ReportContent from "./ReportContent.svelte";
  import type { DecisionMode } from "./report-decision";

  // A report waiting for a decision, with room to read what it is about.
  let {
    report,
    busy,
    onMeasure,
    onResolve,
  }: {
    report: ReportDto;
    busy: boolean;
    onMeasure: (mode: DecisionMode) => void;
    onResolve: (status: ReportResolution) => void;
  } = $props();

  const author = $derived(
    report.target?.targetOwnerUsername ?? report.targetOwner?.username ?? null,
  );
</script>

<div class="bg-surface rounded-2xl p-5 md:p-6">
  <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
    {#if author}<Avatar seed={author} size={38} />{/if}
    <div class="min-w-0 flex-1">
      {#if author}
        <a
          href="/app/admin/users?q={author}"
          class="block truncate font-semibold hover:underline">
          @{author}
        </a>
      {/if}
      <p class="text-soft text-[0.9375rem]">
        {REPORT_TARGET_LABELS[report.targetType]}{report.profilePart
          ? `, ${REPORT_PROFILE_PART_LABELS[report.profilePart]}`
          : ""}, {formatDateTime(report.createdAt)}
      </p>
    </div>
    <div class="flex flex-col text-[0.9375rem] max-md:w-full md:items-end">
      {#if report.target?.editedAfterReport}
        <span class="text-accent">{m.admin_reports_edited_after_report()}</span>
      {/if}
      {#if report.targetOwner && report.targetOwner.reportCount > 1}
        <a
          href="/app/admin/users?q={report.targetOwner.username}"
          class="text-soft hover:underline">
          {m.admin_reports_owner_report_count({
            count: report.targetOwner.reportCount,
          })}
        </a>
      {/if}
    </div>
  </div>

  <ReportContent {report} />

  <div class="mt-5 flex flex-wrap gap-2.5">
    {#if report.target}
      {#if report.targetType === "USER"}
        {@render measure("profile", m.admin_reports_take_measure())}
      {:else if report.targetType === "LIST"}
        {@render measure("list-remove", m.admin_reports_list_remove())}
        {@render measure("list-edit", m.admin_reports_list_record_edit(), true)}
        {#if report.target.href}
          <a class="btn btn-ghost" href={report.target.href}>
            {m.admin_reports_list_open()}
          </a>
        {/if}
      {:else}
        {@render measure("take-down", m.admin_reports_remove_content())}
      {/if}
    {/if}
    <button
      type="button"
      class="btn btn-ghost"
      disabled={busy}
      onclick={() => onResolve("RESOLVED")}>
      {report.targetType === "USER"
        ? m.admin_reports_close_plain()
        : m.admin_reports_close()}
    </button>
    <button
      type="button"
      class="btn btn-ghost"
      disabled={busy}
      onclick={() => onResolve("DISMISSED")}>
      {m.admin_reports_dismiss()}
    </button>
  </div>
</div>

{#snippet measure(mode: DecisionMode, label: string, secondary = false)}
  <button
    type="button"
    class="btn {secondary ? 'btn-ghost' : 'btn-primary'}"
    disabled={busy}
    onclick={() => onMeasure(mode)}>
    {label}
  </button>
{/snippet}
