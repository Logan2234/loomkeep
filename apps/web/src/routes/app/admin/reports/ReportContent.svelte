<script lang="ts">
  import type { ReportDto } from "#lib/api/generated/contracts.js";
  import {
    REPORT_CATEGORY_LABELS,
    REPORT_MOTIF_LABELS,
  } from "#lib/constants/report-labels.js";
  import { m } from "#lib/paraglide/messages.js";
  import { reportTargetLabel } from "#lib/reports/report-target-label.js";
  import { formatDateTime } from "#lib/ui/format.js";

  // What was reported and why: the content to read, the messages around it, and
  // the reporter's own words.
  let { report }: { report: ReportDto } = $props();

  const text = $derived(
    report.target ? reportTargetLabel(report.targetType, report.target) : null,
  );
</script>

{#if text === null}
  <p class="text-soft italic">{m.admin_reports_target_missing()}</p>
{:else if text}
  <p class="text-lg leading-relaxed wrap-anywhere">
    {#if report.target?.href}
      <a href={report.target.href} class="hover:underline">{text}</a>
    {:else}
      {text}
    {/if}
  </p>
{/if}

{#if report.target?.context?.length}
  <ol
    class="mt-3 space-y-1 text-sm"
    aria-label={m.admin_reports_message_context()}>
    {#each report.target.context as line, i (i)}
      <li
        class="flex flex-wrap gap-x-2 rounded-lg px-2.5 py-1 {line.reported
          ? 'bg-danger/10 text-fg font-semibold'
          : 'text-soft'}">
        <span>
          @{line.authorUsername ?? m.admin_reports_deleted_user()}
        </span>
        <span class="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap">
          {line.text ?? m.chat_message_deleted()}
        </span>
        <span class="text-dim font-normal">
          {formatDateTime(line.createdAt)}
        </span>
      </li>
    {/each}
  </ol>
{/if}

<div class="border-accent mt-4 border-l-3 pl-3.5">
  {#if report.category}
    <p class="font-semibold">{REPORT_CATEGORY_LABELS[report.category]}</p>
    {#if report.motif}
      <p class="text-soft text-[0.9375rem]">
        {REPORT_MOTIF_LABELS[report.motif]}
      </p>
    {/if}
  {/if}
  <p class="text-soft text-[0.9375rem] wrap-anywhere">
    {#if report.reporter}
      {m.admin_reports_reported_by()}
      <a
        href="/app/admin/users?q={report.reporter.username}"
        class="ink-link text-fg decoration-dim underline underline-offset-4">
        @{report.reporter.username}
      </a>
    {:else}
      {m.admin_reports_reported_by()}
      {m.admin_reports_deleted_user()}
    {/if}{#if report.reason}&nbsp;: {report.reason}{/if}
  </p>
</div>
