<script lang="ts">
  import Pill from "#lib/ui/Pill.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import type {
    AdminCacheItemDetailDto,
    AdminCacheItemDto,
  } from "#lib/api/generated/contracts.js";
  import { getAdminCacheItem } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Icon from "#lib/ui/Icon.svelte";
  import SidePanel from "#lib/ui/SidePanel.svelte";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { formatDateTime } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import type { Domain } from "@loomkeep/shared/enums";

  // One cached work's detail, over the list it was opened from.
  let {
    item,
    resyncing,
    onresync,
    ondelete,
    onclose,
  }: {
    item: AdminCacheItemDto;
    resyncing: boolean;
    onresync: (detail: AdminCacheItemDetailDto) => void;
    ondelete: (detail: AdminCacheItemDetailDto) => void;
    onclose: () => void;
  } = $props();

  const domainIcon = (d: Domain): IconName => DOMAINS[d]?.icon ?? "tv";

  const detailQuery = createApiQuery(() => ({
    key: keys.admin.cacheItem(item.domain, item.id),
    fetch: () => getAdminCacheItem(item.domain, item.id),
  }));
  const detail = $derived(detailQuery.data);
</script>

<SidePanel {onclose} labelledby="cache-drawer-title" desktopClass="max-w-sm">
  <div class="flex h-full flex-col overflow-y-auto p-5">
    <h2 id="cache-drawer-title" class="sr-only">
      {detail?.title ?? m.common_detail()}
    </h2>
    {#if detailQuery.loading}
      <div class="space-y-4">
        <div class="skeleton h-40 rounded-lg"></div>
        <div class="skeleton h-4 w-2/3 rounded"></div>
        <div class="skeleton h-24 rounded-lg"></div>
      </div>
    {:else if detailQuery.error}
      <div class="mb-4 flex items-center justify-between">
        <span class="font-display font-bold">{m.common_detail()}</span>
        <button
          class="text-dim hover:bg-surface-2 hover:text-fg rounded-full p-1.5"
          aria-label={m.common_close()}
          onclick={onclose}>
          <Icon name="x" class="h-5 w-5" />
        </button>
      </div>
      <QueryErrorBanner
        message={detailQuery.error}
        queryKey={keys.admin.cacheItem(item.domain, item.id)} />
    {:else if detail}
      <div class="mb-5 flex items-start justify-between gap-2">
        <div class="flex min-w-0 items-start gap-3">
          {#if detail.coverUrl}
            <img
              src={detail.coverUrl}
              alt=""
              class="h-24 w-16 shrink-0 rounded object-cover shadow-sm"
              loading="lazy"
              decoding="async" />
          {:else}
            <div
              class="bg-surface-2 text-dim flex h-24 w-16 shrink-0 items-center justify-center rounded">
              <Icon name={domainIcon(detail.domain)} class="h-6 w-6" />
            </div>
          {/if}
          <div class="min-w-0">
            <h2 class="font-display text-lg leading-tight font-bold">
              {detail.title}
            </h2>
            <p class="text-dim mt-1 text-xs">{detail.canonicalSource}</p>
            <div class="mt-1.5 flex flex-wrap gap-1.5">
              {#if detail.stale}
                <Pill tone="accent">
                  {m.admin_cache_stale()}
                </Pill>
              {/if}
              <Pill tone="neutral" outline>
                {detail.referenceCount === 1
                  ? m.admin_cache_accounts_one({ count: 1 })
                  : m.admin_cache_accounts_many({
                      count: detail.referenceCount,
                    })}
              </Pill>
              {#if detail.cachedLocales.length > 1}
                <Pill tone="neutral" outline>
                  {m.admin_cache_languages()}
                  {detail.cachedLocales.join(", ")}
                </Pill>
              {/if}
            </div>
          </div>
        </div>
        <button
          class="text-dim hover:bg-surface-2 hover:text-fg shrink-0 rounded-full p-1.5"
          aria-label={m.common_close()}
          onclick={onclose}>
          <Icon name="x" class="h-5 w-5" />
        </button>
      </div>

      <section class="mb-5">
        <h3
          class="text-dim v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case mb-2 flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
          {m.admin_cache_information()}
          <span class="bg-border h-px flex-1"></span>
        </h3>
        <dl class="space-y-1.5 text-sm">
          <div class="flex justify-between gap-3">
            <dt class="text-dim">{m.admin_cache_last_sync()}</dt>
            <dd class="timecode text-fg text-right">
              {formatDateTime(detail.lastSyncedAt)}
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-dim">{m.admin_cache_added()}</dt>
            <dd class="timecode text-right">
              {formatDateTime(detail.createdAt)}
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-dim">{m.admin_cache_updated()}</dt>
            <dd class="timecode text-right">
              {formatDateTime(detail.updatedAt)}
            </dd>
          </div>
        </dl>
      </section>

      <!-- Saisons (media) -->
      {#if detail.seasons.length > 0}
        <section class="mb-5">
          <h3
            class="text-dim v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case mb-2 flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
            {m.admin_cache_seasons()}{detail.seasons.length})
            <span class="bg-border h-px flex-1"></span>
          </h3>
          <ul class="space-y-1 text-sm">
            {#each detail.seasons as s (s.number)}
              <li
                class="border-border flex items-center justify-between gap-3 rounded-lg border px-3 py-1.5">
                <span class="text-fg truncate">
                  {s.title ?? `${m.common_season()} ${s.number}`}
                </span>
                <span class="timecode shrink-0 text-xs">
                  {s.episodeCount}
                  {m.media_episode_short()}
                </span>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <section class="mb-5">
        <h3
          class="text-dim v2:text-sm v2:font-semibold v2:tracking-normal v2:normal-case mb-2 flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
          {m.admin_cache_external_ids()}
          <span class="bg-border h-px flex-1"></span>
        </h3>
        <ul class="space-y-1">
          {#each detail.externalIds as ext (ext.source + ext.externalId)}
            <li class="flex items-center justify-between gap-3 text-sm">
              <span class="text-dim">{ext.source}</span>
              <span class="timecode text-fg">{ext.externalId}</span>
            </li>
          {/each}
        </ul>
      </section>

      <section class="mt-auto space-y-2 pt-2">
        <a href={detail.detailPath} class="btn btn-ghost w-full">
          {m.admin_cache_open_work()}
          <Icon name="chevron-right" class="h-4 w-4" />
        </a>
        <button
          onclick={() => onresync(detail)}
          disabled={resyncing}
          class="btn btn-primary w-full">
          <Icon
            name="refresh"
            class="h-4 w-4 {resyncing ? 'animate-spin' : ''}" />
          {resyncing ? m.admin_cache_resync_loading() : m.admin_cache_resync()}
        </button>
        {#if detail.referenceCount === 0}
          <button
            onclick={() => ondelete(detail)}
            class="btn btn-danger w-full">
            <Icon name="trash" class="h-4 w-4" />
            {m.admin_cache_delete()}
          </button>
        {:else}
          <p class="text-dim text-center text-xs">
            {m.admin_cache_referenced_by()}
            {detail.referenceCount}
            {m.admin_cache_cannot_delete()}
          </p>
        {/if}
      </section>
    {/if}
  </div>
</SidePanel>
