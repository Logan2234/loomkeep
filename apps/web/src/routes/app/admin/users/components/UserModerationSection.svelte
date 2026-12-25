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
  <div class="{PANEL} v2:order-last v2:md:col-span-2">
    {@render panelTitle(m.admin_user_decisions())}
    {#if moderation.decisions.length}
      <ul class="divide-border divide-y">
        {#each moderation.decisions as decision (decision.id)}
          <li
            class="v2:min-h-12 v2:px-0 v2:text-[0.95rem] flex items-center gap-3 px-4 py-2.5 text-sm">
            <span class="min-w-0 flex-1">
              <span class="text-fg block font-semibold">
                {MEASURE_LABELS[decision.measure]()}
              </span>
              <span class="text-dim v2:text-soft v2:text-sm block text-xs">
                {decision.decidedByName
                  ? `${m.admin_user_decided_by({ name: decision.decidedByName })} · `
                  : ""}{decision.tosClause}
              </span>
            </span>
            <span
              class="text-dim timecode v2:text-soft v2:text-sm text-xs whitespace-nowrap">
              {formatDate(decision.decidedAt, DATE_MEDIUM_OPTIONS)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-dim v2:text-soft v2:px-0 v2:py-1.5 px-4 py-3 text-sm">
        {m.admin_user_decisions_empty()}
      </p>
    {/if}
  </div>

  <div class={PANEL}>
    {@render panelTitle(m.admin_user_section_moderation())}
    <dl class="divide-border divide-y">
      <div
        class="v2:min-h-11.5 v2:items-center v2:px-0 v2:text-[0.95rem] flex items-start justify-between gap-3 px-4 py-2.5 text-sm">
        <dt class="text-dim v2:text-soft">{m.admin_user_reports_filed()}</dt>
        <dd class="font-semibold">
          {#if moderation.reportsFiled}
            <a
              href="/app/admin/reports?reporter={user.id}"
              class="link-accent v2:text-fg v2:flex v2:items-center v2:gap-3">
              {formatNumber(moderation.reportsFiled)}
              <Icon
                name="chevron-right"
                class="v2:block text-dim hidden h-4 w-4" />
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
