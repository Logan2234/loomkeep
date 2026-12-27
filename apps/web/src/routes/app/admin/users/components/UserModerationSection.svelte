<script lang="ts">
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import {
    DATE_MEDIUM_OPTIONS,
    formatDate,
    formatNumber,
  } from "#lib/ui/format.js";
  import Icon from "#lib/ui/Icon.svelte";
  import { m } from "#lib/paraglide/messages.js";
  import { MEASURE_LABELS } from "../account-labels";
  import { PANEL, PANELS, panelTitle, row } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const moderation = $derived(detail.moderation);
</script>

<div class={PANELS}>
  <div class="{PANEL} order-last md:col-span-2">
    {@render panelTitle(m.admin_user_decisions())}
    {#if moderation.decisions.length}
      <ul class="divide-border divide-y">
        {#each moderation.decisions as decision (decision.id)}
          <li
            class="flex min-h-12 items-center gap-3 px-0 py-2.5 text-sm text-[0.95rem]">
            <span class="min-w-0 flex-1">
              <span class="text-fg block font-semibold">
                {MEASURE_LABELS[decision.measure]()}
              </span>
              <span class="text-soft block text-sm">
                {decision.decidedByName
                  ? `${m.admin_user_decided_by({ name: decision.decidedByName })} · `
                  : ""}{decision.tosClause}
              </span>
            </span>
            <span class="timecode text-soft text-sm whitespace-nowrap">
              {formatDate(decision.decidedAt, DATE_MEDIUM_OPTIONS)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-soft px-0 py-1.5 text-sm">
        {m.admin_user_decisions_empty()}
      </p>
    {/if}
  </div>

  <div class={PANEL}>
    {@render panelTitle(m.admin_user_section_moderation())}
    <dl class="divide-border divide-y">
      <div
        class="flex min-h-11.5 items-center justify-between gap-3 px-0 py-2.5 text-sm text-[0.95rem]">
        <dt class="text-soft">{m.admin_user_reports_filed()}</dt>
        <dd class="font-semibold">
          {#if moderation.reportsFiled}
            <a
              href="/app/admin/reports?reporter={user.id}"
              class="link-accent text-fg flex items-center gap-3">
              {formatNumber(moderation.reportsFiled)}
              <Icon name="chevron-right" class="text-dim block h-4 w-4" />
            </a>
          {:else}
            0
          {/if}
        </dd>
      </div>
      {@render row(m.admin_user_blocking(), formatNumber(moderation.blocking))}
      {@render row(
        m.admin_user_blocked_by(),
        formatNumber(moderation.blockedBy),
      )}
    </dl>
  </div>
</div>
