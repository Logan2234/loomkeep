<script lang="ts">
  import type { AdminUserDetailDto } from "#lib/api/generated/contracts.js";
  import { formatDate, formatNumber } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { MEASURE_LABELS } from "../account-labels";
  import { row, panelTitle } from "./account-snippets.svelte";

  let { detail }: { detail: AdminUserDetailDto } = $props();
  const user = $derived(detail.user);
  const moderation = $derived(detail.moderation);
</script>

<div class="grid gap-3 md:grid-cols-2">
  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_user_decisions())}
    {#if moderation.decisions.length}
      <ul class="divide-border divide-y">
        {#each moderation.decisions as decision (decision.id)}
          <li class="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span class="min-w-0 flex-1">
              <span class="text-fg block font-semibold">
                {MEASURE_LABELS[decision.measure]()}
              </span>
              <span class="text-dim block text-xs">
                {decision.decidedByName
                  ? `${m.admin_user_decided_by({ name: decision.decidedByName })} · `
                  : ""}{decision.tosClause}
              </span>
            </span>
            <span class="text-dim timecode text-xs whitespace-nowrap">
              {formatDate(decision.decidedAt)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-dim px-4 py-3 text-sm">
        {m.admin_user_decisions_empty()}
      </p>
    {/if}
  </div>

  <div class="card v2:rounded-2xl v2:border-0 overflow-hidden">
    {@render panelTitle(m.admin_user_section_moderation())}
    <dl class="divide-border divide-y">
      <div class="flex items-start justify-between gap-3 px-4 py-2.5 text-sm">
        <dt class="text-dim">{m.admin_user_reports_filed()}</dt>
        <dd class="font-semibold">
          {#if moderation.reportsFiled}
            <a href="/app/admin/reports?reporter={user.id}" class="link-accent">
              {formatNumber(moderation.reportsFiled)}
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
